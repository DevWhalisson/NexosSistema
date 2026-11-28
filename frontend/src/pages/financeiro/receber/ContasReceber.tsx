import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Banknote, HandCoins, Pencil, Plus, Search } from 'lucide-react';
import {
  baixarConta, FORMAS_PAGAMENTO, hojeISO, listarContas, saldoConta, situacaoConta, valorRecebido,
  type ContaReceber, type SituacaoConta,
} from '../../../services/contaReceberStorage';
import { formatarMoeda } from '../../../utils/produtoForm';
import '../Financeiro.css';

const FILTROS = ['Todas', 'Aberta', 'Parcial', 'Vencida', 'Recebida', 'Cancelada'] as const;
const formatarDia = (iso: string) => iso.split('-').reverse().join('/');

export const ContasReceber: React.FC = () => {
  const navigate = useNavigate();
  const [lista, setLista] = useState(() => listarContas());
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>('Todas');
  const [busca, setBusca] = useState('');
  const [baixa, setBaixa] = useState<ContaReceber | null>(null);
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [forma, setForma] = useState<string>(FORMAS_PAGAMENTO[0]);
  const [erro, setErro] = useState('');

  const comSituacao = useMemo(() => lista.map((c) => ({ c, situacao: situacaoConta(c) as SituacaoConta })), [lista]);

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return comSituacao.filter(({ c, situacao }) =>
      (filtro === 'Todas' || situacao === filtro)
      && (!t || String(c.numero) === t || c.cliente.toLowerCase().includes(t) || c.descricao.toLowerCase().includes(t)));
  }, [comSituacao, filtro, busca]);

  const resumo = useMemo(() => {
    const mes = hojeISO().slice(0, 7);
    const soma = (f: (x: { c: ContaReceber; situacao: SituacaoConta }) => boolean, v: (c: ContaReceber) => number) =>
      comSituacao.filter(f).reduce((s, x) => s + v(x.c), 0);
    return {
      aReceber: soma((x) => x.situacao !== 'Cancelada', saldoConta),
      vencido: soma((x) => x.situacao === 'Vencida', saldoConta),
      recebidoMes: comSituacao.filter((x) => x.situacao !== 'Cancelada')
        .flatMap((x) => x.c.recebimentos).filter((r) => r.data.startsWith(mes)).reduce((s, r) => s + r.valor, 0),
    };
  }, [comSituacao]);

  const abrirBaixa = (c: ContaReceber) => {
    setBaixa(c); setValor(String(saldoConta(c))); setData(hojeISO()); setForma(FORMAS_PAGAMENTO[0]); setErro('');
  };

  const confirmarBaixa = () => {
    if (!baixa) return;
    const r = baixarConta(baixa.id, { data, valor: Number(valor), forma });
    if (!r.success) return setErro(r.error ?? 'Falha ao registrar o recebimento.');
    setLista(listarContas());
    setBaixa(null);
  };

  return (
    <div className="fin-page">
      <div className="fin-header">
        <button className="fin-back" onClick={() => navigate('/financeiro')} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="fin-header-icon"><Banknote size={24} /></div>
        <div className="fin-header-text">
          <h1 className="fin-title">Contas a receber</h1>
          <p className="fin-subtitle">Títulos, vencimentos e recebimentos de clientes</p>
        </div>
        <button className="fin-btn" onClick={() => navigate('/financeiro/contas-a-receber/nova')}><Plus size={16} /> Nova conta</button>
      </div>

      <div className="fin-resumo">
        <div className="fin-resumo-item"><span>Total a receber</span><strong>{formatarMoeda(resumo.aReceber)}</strong></div>
        <div className="fin-resumo-item alerta"><span>Vencido</span><strong>{formatarMoeda(resumo.vencido)}</strong></div>
        <div className="fin-resumo-item ok"><span>Recebido no mês</span><strong>{formatarMoeda(resumo.recebidoMes)}</strong></div>
      </div>

      <div className="fin-card">
        <div className="fin-filtros">
          <label className="fin-busca">
            <Search size={16} />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Número, cliente ou descrição" aria-label="Buscar conta" />
          </label>
          <select className="fin-campo" style={{ minHeight: 42 }} value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)} aria-label="Filtrar por situação">
            {FILTROS.map((f) => <option key={f} value={f}>{f === 'Todas' ? 'Todas as situações' : f}</option>)}
          </select>
        </div>

        <div className="fin-scroll">
          <table className="fin-table">
            <thead>
              <tr><th>Nº</th><th>Cliente</th><th>Descrição</th><th>Vencimento</th><th>Situação</th><th className="d">Valor</th><th className="d">Recebido</th><th className="d">Saldo</th><th aria-label="Ações" /></tr>
            </thead>
            <tbody>
              {filtradas.map(({ c, situacao }) => (
                <tr key={c.id}>
                  <td>{c.numero}</td>
                  <td>{c.cliente || 'Consumidor'}</td>
                  <td>{c.descricao}{c.parcela && ` (${c.parcela})`}</td>
                  <td>{formatarDia(c.vencimento)}</td>
                  <td><span className={`fin-situacao fin-${situacao.toLowerCase()}`}>{situacao}</span></td>
                  <td className="d">{formatarMoeda(c.valor)}</td>
                  <td className="d">{formatarMoeda(valorRecebido(c))}</td>
                  <td className="d">{situacao === 'Cancelada' ? '-' : formatarMoeda(saldoConta(c))}</td>
                  <td className="fin-acoes">
                    {(situacao === 'Aberta' || situacao === 'Parcial' || situacao === 'Vencida') && (
                      <button className="fin-icone" onClick={() => abrirBaixa(c)} aria-label={`Receber conta ${c.numero}`} title="Receber"><HandCoins size={16} /></button>
                    )}
                    <button className="fin-icone" onClick={() => navigate(`/financeiro/contas-a-receber/${c.id}`)} aria-label={`Abrir conta ${c.numero}`} title="Abrir"><Pencil size={16} /></button>
                  </td>
                </tr>
              ))}
              {filtradas.length === 0 && (
                <tr><td colSpan={9} className="fin-vazio">{lista.length ? 'Nenhuma conta encontrada.' : 'Nenhuma conta a receber cadastrada ainda.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {baixa && (
        <div className="fin-modal-fundo" role="dialog" aria-modal="true" aria-label="Receber conta" onKeyDown={(e) => e.key === 'Escape' && setBaixa(null)}>
          <div className="fin-modal">
            <h2>Receber conta nº {baixa.numero}</h2>
            <p className="fin-msg">{baixa.cliente || 'Consumidor'} · saldo {formatarMoeda(saldoConta(baixa))}</p>
            <label className="fin-campo">Valor recebido
              <input type="number" min="0" step="0.01" autoFocus value={valor} onChange={(e) => setValor(e.target.value)} />
            </label>
            <label className="fin-campo">Data do recebimento
              <input type="date" value={data} max={hojeISO()} onChange={(e) => setData(e.target.value)} />
            </label>
            <label className="fin-campo">Forma de pagamento
              <select value={forma} onChange={(e) => setForma(e.target.value)}>
                {FORMAS_PAGAMENTO.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
            {erro && <p className="fin-msg erro" role="alert">{erro}</p>}
            <div className="fin-rodape">
              <button className="fin-btn fin-btn-sec" onClick={() => setBaixa(null)}>Cancelar</button>
              <button className="fin-btn" onClick={confirmarBaixa}>Confirmar recebimento</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
