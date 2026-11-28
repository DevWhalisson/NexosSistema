import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronRight, ClipboardCheck } from 'lucide-react';
import {
  apurarDia, diferenca, formasApuradas, listarConferencias, salvarConferencia, totalContado, totalEsperado,
  type ConferenciaCaixa as Conferencia,
} from '../../../services/conferenciaCaixaStorage';
import { hojeISO } from '../../../services/contaReceberStorage';
import { obterUsuarioAtual } from '../../../utils/produtoPermissoes';
import { formatarMoeda } from '../../../utils/produtoForm';
import '../Financeiro.css';

const formatarDia = (iso: string) => iso.split('-').reverse().join('/');
const classeDif = (d: number) => (d === 0 ? '' : d > 0 ? 'fin-pos' : 'fin-neg');
const textoDif = (d: number) => `${d > 0 ? '+' : ''}${formatarMoeda(d)}`;

export const ConferenciaCaixa: React.FC = () => {
  const navigate = useNavigate();
  const [historico, setHistorico] = useState(() => listarConferencias());
  const [data, setData] = useState(hojeISO());
  const [operador, setOperador] = useState('');
  const [fundo, setFundo] = useState('');
  const [sangrias, setSangrias] = useState('');
  const [contados, setContados] = useState<Record<string, string>>({});
  const [observacoes, setObservacoes] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const [apuracao, setApuracao] = useState(() => apurarDia(data, operador));
  const [msg, setMsg] = useState<{ texto: string; erro: boolean } | null>(null);

  // O PDV roda em outra guia: reapura quando ela grava uma venda ou quando esta guia volta ao foco.
  useEffect(() => {
    const atualizar = () => setApuracao(apurarDia(data, operador));
    atualizar();
    window.addEventListener('storage', atualizar);
    window.addEventListener('focus', atualizar);
    return () => { window.removeEventListener('storage', atualizar); window.removeEventListener('focus', atualizar); };
  }, [data, operador]);

  const fundoN = Number(fundo) || 0;
  const sangriasN = Number(sangrias) || 0;

  const linhas = useMemo(() => formasApuradas(apuracao.vendas, apuracao.recebimentos).map((forma) => {
    const vendas = apuracao.vendas.get(forma) ?? 0;
    const recebimentos = apuracao.recebimentos.get(forma) ?? 0;
    const ajuste = forma === 'Dinheiro' ? fundoN - sangriasN : 0; // fundo de troco entra e sangria sai só do dinheiro
    const esperado = Math.round((vendas + recebimentos + ajuste) * 100) / 100;
    return { forma, vendas, recebimentos, esperado, contado: contados[forma] ?? '' };
  }), [apuracao, fundoN, sangriasN, contados]);

  const trocarFiltro = (d: string, o: string) => { setData(d); setOperador(o); setContados({}); setMsg(null); };

  const salvar = () => {
    if (!data) return setMsg({ texto: 'Informe a data.', erro: true });
    if (fundoN < 0 || sangriasN < 0) return setMsg({ texto: 'Fundo de troco e sangrias não podem ser negativos.', erro: true });
    const faltando = linhas.find((l) => l.contado === '' && l.esperado !== 0);
    if (faltando) return setMsg({ texto: `Informe o valor contado em ${faltando.forma}.`, erro: true });
    if (linhas.some((l) => Number(l.contado) < 0)) return setMsg({ texto: 'O valor contado não pode ser negativo.', erro: true });
    const r = salvarConferencia({
      data, operador, conferidoPor: obterUsuarioAtual()?.nome ?? 'Sistema', fundoTroco: fundoN, sangrias: sangriasN,
      linhas: linhas.map((l) => ({ forma: l.forma, vendas: l.vendas, recebimentos: l.recebimentos, esperado: l.esperado, contado: Number(l.contado) || 0 })),
      observacoes: observacoes.trim(),
    });
    if (!r.success) return setMsg({ texto: r.error ?? 'Falha ao salvar.', erro: true });
    setHistorico(listarConferencias());
    setFundo(''); setSangrias(''); setContados({}); setObservacoes('');
    setMsg({ texto: 'Conferência registrada.', erro: false });
  };

  const totais = {
    esperado: linhas.reduce((s, l) => s + l.esperado, 0),
    contado: linhas.reduce((s, l) => s + (Number(l.contado) || 0), 0),
  };
  const difTotal = diferenca(totais.esperado, totais.contado);

  return (
    <div className="fin-page">
      <div className="fin-header">
        <button className="fin-back" onClick={() => navigate('/financeiro')} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="fin-header-icon"><ClipboardCheck size={24} /></div>
        <div className="fin-header-text">
          <h1 className="fin-title">Conferência de caixa</h1>
          <p className="fin-subtitle">Compare o valor esperado com o valor contado, por forma de pagamento</p>
        </div>
      </div>

      <div className="fin-card">
        <h2>Nova conferência</h2>
        <div className="fin-campos">
          <label className="fin-campo">Data
            <input type="date" value={data} max={hojeISO()} onChange={(e) => trocarFiltro(e.target.value, operador)} />
          </label>
          <label className="fin-campo">Operador
            <select value={operador} onChange={(e) => trocarFiltro(data, e.target.value)}>
              <option value="">Todos os operadores</option>
              {apuracao.operadores.map((o) => <option key={o}>{o}</option>)}
            </select>
          </label>
          <label className="fin-campo">Fundo de troco (R$)
            <input type="number" min="0" step="0.01" value={fundo} onChange={(e) => setFundo(e.target.value)} />
          </label>
          <label className="fin-campo">Sangrias (R$)
            <input type="number" min="0" step="0.01" value={sangrias} onChange={(e) => setSangrias(e.target.value)} />
          </label>
        </div>

        <div className="fin-scroll">
          <table className="fin-table">
            <thead>
              <tr><th>Forma</th><th className="d">Vendas (PDV)</th><th className="d">Contas recebidas</th><th className="d">Esperado</th><th className="d">Contado</th><th className="d">Diferença</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.forma}>
                  <td>{l.forma}</td>
                  <td className="d">{formatarMoeda(l.vendas)}</td>
                  <td className="d">{formatarMoeda(l.recebimentos)}</td>
                  <td className="d">{formatarMoeda(l.esperado)}</td>
                  <td className="d">
                    <input type="number" min="0" step="0.01" value={l.contado} aria-label={`Valor contado em ${l.forma}`}
                      onChange={(e) => setContados({ ...contados, [l.forma]: e.target.value })} />
                  </td>
                  <td className={`d ${l.contado === '' ? '' : classeDif(diferenca(l.esperado, Number(l.contado)))}`}>
                    {l.contado === '' ? '-' : textoDif(diferenca(l.esperado, Number(l.contado)))}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Total</td>
                <td className="d">{formatarMoeda(totais.esperado)}</td>
                <td className="d">{formatarMoeda(totais.contado)}</td>
                <td className={`d ${classeDif(difTotal)}`}>{textoDif(difTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="fin-msg">Esperado em dinheiro = vendas + contas recebidas + fundo de troco − sangrias. Diferença positiva é sobra; negativa é falta.</p>

        <label className="fin-campo">Observações
          <textarea rows={2} maxLength={500} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Motivo de diferenças, ocorrências do turno..." />
        </label>
        <div className="fin-rodape">
          {msg && <span className={`fin-msg ${msg.erro ? 'erro' : 'ok'}`} role="alert">{msg.texto}</span>}
          <button className="fin-btn" onClick={salvar}>Registrar conferência</button>
        </div>
      </div>

      <div className="fin-card">
        <h2>Conferências registradas</h2>
        <div className="fin-scroll">
          <table className="fin-table">
            <thead>
              <tr><th aria-label="Detalhes" /><th>Nº</th><th>Data</th><th>Operador</th><th>Conferido por</th><th>Status</th><th className="d">Esperado</th><th className="d">Contado</th><th className="d">Diferença</th></tr>
            </thead>
            <tbody>
              {historico.map((c: Conferencia) => {
                const dif = diferenca(totalEsperado(c), totalContado(c));
                const aberta = aberto === c.id;
                return (
                  <React.Fragment key={c.id}>
                    <tr>
                      <td><button className="fin-icone" onClick={() => setAberto(aberta ? null : c.id)} aria-label={`Detalhes da conferência ${c.numero}`} aria-expanded={aberta}>{aberta ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button></td>
                      <td>{c.numero}</td>
                      <td>{formatarDia(c.data)}</td>
                      <td>{c.operador || 'Todos'}</td>
                      <td>{c.conferidoPor}</td>
                      <td><span className={`fin-situacao ${dif === 0 ? 'fin-conferido' : 'fin-divergente'}`}>{dif === 0 ? 'Conferido' : 'Divergente'}</span></td>
                      <td className="d">{formatarMoeda(totalEsperado(c))}</td>
                      <td className="d">{formatarMoeda(totalContado(c))}</td>
                      <td className={`d ${classeDif(dif)}`}>{textoDif(dif)}</td>
                    </tr>
                    {aberta && (
                      <tr>
                        <td colSpan={9}>
                          {c.linhas.filter((l) => l.esperado || l.contado).map((l) => (
                            <div key={l.forma}>{l.forma}: esperado {formatarMoeda(l.esperado)} · contado {formatarMoeda(l.contado)} · <span className={classeDif(diferenca(l.esperado, l.contado))}>{textoDif(diferenca(l.esperado, l.contado))}</span></div>
                          ))}
                          <div className="fin-msg">Fundo de troco {formatarMoeda(c.fundoTroco)} · Sangrias {formatarMoeda(c.sangrias)}{c.observacoes && ` · ${c.observacoes}`}</div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {historico.length === 0 && <tr><td colSpan={9} className="fin-vazio">Nenhuma conferência registrada ainda.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
