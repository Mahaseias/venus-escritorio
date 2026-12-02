// Empresas clientes: cadastro, usuários, agentes e estado de cada escritório.
// Com DATABASE_URL usa o Postgres do Neon por HTTPS (sem dependências). Sem ela, lê um arquivo de teste (REPO_FAKE) ou fica vazio.
import {readFileSync} from 'node:fs';

const SETORES = [
  {id: 'secretaria', nome: 'Atendimento', sala: 'Recepção', cor: '#ffb38e'},
  {id: 'marketing', nome: 'Marketing', sala: 'Estúdio de marketing', cor: '#e5a5ee'},
  {id: 'dev', nome: 'Operações', sala: 'Sala de operações', cor: '#82d9db'}
];
// Franquia de IA: cada plano inclui um teto mensal de custo de IA (em dólar, preço de tabela da Anthropic por milhão de tokens).
// Ao atingir o teto, os agentes param até o mês virar ou o plano mudar. Dá para ajustar por empresa em limites.ia_mes_usd.
const PRECO = {sonnet: [2, 10], haiku: [0.10, 0.50]};   // [entrada, saída]
export const FRANQUIA_USD = {teste: 1.5, essencial: 8, equipe: 25, empresa: 60};
export const AGENTES_PLANO = {teste: 6, essencial: 3, equipe: 6, empresa: 12};   // quantos agentes cada plano comporta
const tipoModelo = m => /haiku/.test(m || '') ? 'haiku' : 'sonnet';
const custoTokens = (k, entrada, saida) => (entrada * PRECO[k][0] + saida * PRECO[k][1]) / 1e6;
const mesAtual = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Cuiaba', year: 'numeric', month: '2-digit'}).format(new Date());
const soDigitos = s => String(s || '').replace(/\D/g, '');
function exibirFone(d) { d = d.replace(/^55/, ''); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : d; }

// monta a configuração do escritório a partir das linhas do banco
function montar(emp, usuarios, agentes, estado, extras) {
  const funcionarios = agentes.filter(a => a.ativo !== false).map(a => ({...(a.perfil || {}), id: a.slug, nome: a.nome, cargo: a.cargo, setor: a.setor, modelo: a.modelo || 'character-female-a',
    turno: a.turno && a.turno.inicio ? a.turno : {dias: [0, 1, 2, 3, 4, 5, 6], inicio: '08:00', fim: '18:00'}, rotinas: [], faz: (a.perfil || {}).faz || a.funcoes || [], hobbies: (a.perfil || {}).hobbies || [], bio: (a.perfil || {}).bio || '', instrucoes: (a.perfil || {}).instrucoes || ''}));
  const fone = soDigitos(emp.whatsapp), sec = funcionarios.find(f => f.setor === 'secretaria') || funcionarios[0];
  const cfg = {fuso: 'America/Cuiaba', setores: SETORES, funcionarios,
    empresa: {cenario: emp.cenario || 'moderno', estilo: (emp.limites || {}).estilo || 'padrao', logo: (emp.limites || {}).logo || '', nome: emp.nome, sobre: emp.sobre || '', oferece: emp.oferece || [], site: emp.site || '', secretaria: sec && sec.id,
      ...(fone.length >= 10 ? {comercial: {nome: 'Comercial', whatsapp: fone.length <= 11 ? '55' + fone : fone, exibicao: exibirFone(fone)}} : {})},
    reunioes: funcionarios.length > 1 ? [{id: 'alinhamento', nome: 'Alinhamento e estratégia', hora: '08:00', dias: [1, 2, 3, 4, 5], participantes: funcionarios.slice(0, 6).map(f => f.id),
      foco: 'Alinhar o dia: o que foi feito, o que falhou e por quê, recados da recepção e ideias para a empresa crescer.'}] : []};
  const lista = usuarios.map(u => ({email: String(u.email).toLowerCase(), nome: u.nome, hash: u.hash, papel: u.papel}));
  let mes = mesAtual(), gasto = Number(extras.gastoMes) || 0;
  const teto = () => Number((emp.limites || {}).ia_mes_usd) || FRANQUIA_USD[emp.plano] || FRANQUIA_USD.essencial;
  const franquia = () => { if (mesAtual() !== mes) { mes = mesAtual(); gasto = 0; }
    return {usado: Math.round(gasto * 1e4) / 1e4, limite: teto(), pct: Math.min(100, Math.round(gasto / teto() * 100)), estourou: gasto >= teto()}; };
  const uso = (u, modelo) => { franquia(); gasto += custoTokens(tipoModelo(modelo), (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), u.output_tokens || 0); if (extras.uso) extras.uso(u, modelo); };
  const maxAgentes = () => Number((emp.limites || {}).agentes_max) || AGENTES_PLANO[emp.plano] || AGENTES_PLANO.essencial;
  const ativo = () => emp.status === 'ativa' && (emp.plano !== 'teste' || !emp.teste_ate || Date.now() < new Date(emp.teste_ate).getTime());
  return {cfg, X: {slug: emp.slug, estado, limites: emp.limites || {}, dominio: () => emp.dominio || '', definirDominio: async v => { await extras.gravaDominio(v); emp.dominio = v; }, definirTurno: async (ag, turno) => { if (extras.gravaTurno) await extras.gravaTurno(ag, turno); }, usuarios: () => lista, liberado: ativo,
    plano: () => ({plano: emp.plano, status: emp.status, ate: emp.teste_ate ? new Date(emp.teste_ate).getTime() : null, liberado: ativo(), ia_pct: franquia().pct, ia_acabou: franquia().estourou, agentes_max: maxAgentes()}), ...extras, franquia, uso, maxAgentes}};
}

function fake(arquivo) {
  let dados = {}; try { if (arquivo) dados = JSON.parse(readFileSync(arquivo, 'utf8')); } catch (e) { console.error('REPO_FAKE inválido:', e.message); }
  const estados = {};
  return {tipo: arquivo ? 'arquivo de teste' : 'desligado (sem DATABASE_URL)', grava: !!arquivo,
    async porDominio(h) { return Object.keys(dados).find(k => dados[k].empresa.dominio === h) || null; },
    async livre(slug, email) { return {slug: !dados[slug], email: !Object.values(dados).some(e => (e.usuarios || []).some(u => u.email === email))}; },
    async criar(d) { dados[d.empresa.slug] = {empresa: d.empresa, usuarios: [{...d.usuario, papel: 'dono'}], agentes: d.agentes}; },
    async carregar(slug) { const e = dados[slug]; if (!e) return null;
      return montar({slug, ...e.empresa}, e.usuarios || [], e.agentes || [], estados[slug] || null, {salvar: st => { estados[slug] = JSON.parse(JSON.stringify(st)); }, uso() {}, gravaTurno: async (ag, turno) => { const a = (e.agentes || []).find(x => x.slug === ag); if (a) a.turno = turno; }, gravaDominio: async v => { if (v && Object.keys(dados).some(k => k !== slug && dados[k].empresa.dominio === v)) throw Object.assign(new Error('em uso'), {code: 'EM_USO'}); e.empresa.dominio = v; }}); }};
}

function neon(url) {
  const host = new URL(url).hostname, alvos = [`https://api.${host.split('.').slice(1).join('.')}/sql`, `https://${host}/sql`]; let alvo = 0;
  const texto = v => v == null ? null : typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v);
  const tipo = {16: v => v === 't' || v === 'true', 20: Number, 21: Number, 23: Number, 114: JSON.parse, 3802: JSON.parse, 1184: v => v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')};
  async function q(sql, params = []) {
    for (let t = 0; ; t++) {
      try {
        const r = await fetch(alvos[alvo], {method: 'POST', signal: AbortSignal.timeout(15000), body: JSON.stringify({query: sql, params: params.map(texto)}),
          headers: {'Neon-Connection-String': url, 'Neon-Raw-Text-Output': 'true', 'Neon-Array-Mode': 'false', 'Content-Type': 'application/json'}});
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(`HTTP ${r.status} ${j.message || ''}`);
        const conv = (j.fields || []).map(f => [f.name, tipo[f.dataTypeID]]);
        return (j.rows || []).map(row => { for (const [n, fn] of conv) if (fn && row[n] != null) row[n] = fn(row[n]); return row; });
      } catch (e) { if (t === 0 && alvos.length > 1 && !/HTTP 4/.test(e.message)) { alvo = 1 - alvo; continue; } throw e; }
    }
  }
  q('select count(*)::int as n from empresas').then(r => console.log(`Banco conectado (${alvos[alvo]}) · ${r[0].n} empresas`)).catch(e => console.error('Banco indisponível:', e.message));
  return {tipo: 'banco Neon', q, grava: true,
    async porDominio(h) { const [r] = await q('select slug from empresas where dominio = $1', [h]); return r ? r.slug : null; },
    async livre(slug, email) { const [r] = await q('select (select count(*) from empresas where slug = $1)::int as s, (select count(*) from usuarios where email = $2)::int as e', [slug, email]); return {slug: !r.s, email: !r.e}; },
    async criar(d) { const e = d.empresa;
      const [emp] = await q(`insert into empresas (slug, nome, sobre, oferece, site, whatsapp, cenario, plano, status, teste_ate, limites) values ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10::timestamptz,$11::jsonb) returning id`,
        [e.slug, e.nome, e.sobre, JSON.stringify(e.oferece), e.site, e.whatsapp, e.cenario, e.plano, e.status, e.teste_ate, JSON.stringify(e.limites)]);
      try {
        await q('insert into usuarios (empresa_id, email, nome, hash, papel) values ($1,$2,$3,$4,$5)', [emp.id, d.usuario.email, d.usuario.nome, d.usuario.hash, 'dono']);
        for (const a of d.agentes) await q('insert into agentes (empresa_id, slug, nome, cargo, setor, modelo, turno, perfil, funcoes, catalogo) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10)',
          [emp.id, a.slug, a.nome, a.cargo, a.setor, a.modelo, JSON.stringify(a.turno), JSON.stringify(a.perfil), JSON.stringify(a.funcoes), a.catalogo]);
      } catch (err) { await q('delete from empresas where id = $1', [emp.id]).catch(() => {}); throw err; }   // cadastro pela metade não fica no banco
    },
    async consumo() {
      const linhas = await q(`select e.slug, e.nome, e.plano, e.status, e.teste_ate, e.limites->>'ia_mes_usd' as ia_mes_usd, e.criado_em, coalesce(json_object_agg(u.tipo, u.n) filter (where u.tipo is not null), '{}')::jsonb as uso
        from empresas e left join (select empresa_id, tipo, sum(n)::float8 as n from uso where dia >= date_trunc('month', now() at time zone 'America/Cuiaba')::date group by 1, 2) u on u.empresa_id = e.id
        group by e.id order by e.criado_em desc`);
      return linhas.map(e => { const t = e.uso || {}, gasto = ['sonnet', 'haiku'].reduce((v, k) => v + custoTokens(k, t['entrada_' + k] || 0, t['saida_' + k] || 0), 0), teto = Number(e.ia_mes_usd) || FRANQUIA_USD[e.plano] || FRANQUIA_USD.essencial;
        return {slug: e.slug, nome: e.nome, plano: e.plano, status: e.status, teste_ate: e.teste_ate, criada: e.criado_em, chamadas: (t.chamadas_sonnet || 0) + (t.chamadas_haiku || 0), gasto_usd: Math.round(gasto * 1e4) / 1e4, teto_usd: teto, pct: Math.min(100, Math.round(gasto / teto * 100))}; });
    },
    async carregar(slug) {
      const [emp] = await q('select * from empresas where slug = $1', [slug]); if (!emp) return null;
      const [usuarios, agentes, est, usoMes] = await Promise.all([q('select email, nome, hash, papel from usuarios where empresa_id = $1', [emp.id]),
        q('select * from agentes where empresa_id = $1 and ativo order by criado_em', [emp.id]), q('select dados from estado where empresa_id = $1', [emp.id]),
        q(`select tipo, sum(n)::float8 as n from uso where empresa_id = $1 and dia >= date_trunc('month', now() at time zone 'America/Cuiaba')::date group by tipo`, [emp.id]).catch(() => [])]);
      const tot = Object.fromEntries(usoMes.map(r => [r.tipo, Number(r.n) || 0]));
      const gastoMes = ['sonnet', 'haiku'].reduce((v, k) => v + custoTokens(k, tot['entrada_' + k] || 0, tot['saida_' + k] || 0), 0);
      const pend = {}; let timer = null;
      const uso = (u, modelo) => { const k = /haiku/.test(modelo || '') ? 'haiku' : 'sonnet';
        pend['chamadas_' + k] = (pend['chamadas_' + k] || 0) + 1; pend['entrada_' + k] = (pend['entrada_' + k] || 0) + (u.input_tokens || 0); pend['saida_' + k] = (pend['saida_' + k] || 0) + (u.output_tokens || 0);
        if (!timer) timer = setTimeout(async () => { timer = null; const lote = Object.entries(pend); for (const [k2] of lote) delete pend[k2];
          for (const [t, n] of lote) await q(`insert into uso (empresa_id, dia, tipo, n) values ($1, (now() at time zone 'America/Cuiaba')::date, $2, $3) on conflict (empresa_id, dia, tipo) do update set n = uso.n + excluded.n`, [emp.id, t, n]).catch(e => console.error('Uso:', e.message)); }, 30000); };
      const salvar = st => q('insert into estado (empresa_id, dados, atualizado) values ($1, $2::jsonb, now()) on conflict (empresa_id) do update set dados = excluded.dados, atualizado = now()', [emp.id, JSON.stringify(st)]).catch(e => console.error(`Estado de ${slug}:`, e.message));
      const gravaDominio = async v => { try { await q('update empresas set dominio = $2 where id = $1', [emp.id, v || null]); } catch (e) { if (/23505|duplicate|HTTP 400/.test(e.message)) throw Object.assign(new Error('em uso'), {code: 'EM_USO'}); throw e; } };
      const gravaTurno = (ag, turno) => q('update agentes set turno = $3::jsonb where empresa_id = $1 and slug = $2', [emp.id, ag, JSON.stringify(turno)]);
      return montar(emp, usuarios, agentes, est[0] ? est[0].dados : null, {salvar, uso, gravaDominio, gastoMes, gravaTurno});
    }};
}

export function criarRepo() { return process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : fake(process.env.REPO_FAKE); }
