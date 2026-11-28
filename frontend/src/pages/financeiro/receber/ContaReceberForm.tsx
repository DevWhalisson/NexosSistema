import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, Undo2 } from 'lucide-react';
import { clientesData } from '../../../data/clientes';
import {
  cancelarConta, criarContas, estornarRecebimento, hojeISO, obterConta, saldoConta, salvarConta, situacaoConta, valorRecebido,
} from '../../../services/contaReceberStorage';
import { formatarMoeda } from '../../../utils/produtoForm';
import '../Financeiro.css';

const VOLTAR = '/financeiro/contas-a-receber';
const MAX_PARCELAS = 60;
const formatarDia = (iso: string) => iso.split('-').reverse().join('/');

export const ContaReceberForm: React.FC = () => {
  const navigate = useNavigate();
  const { contaId } = useParams<{ contaId: string }>();
  const novo = contaId === 'nova';
  const [existente, setExistente] = useState(() => (novo || !contaId ? undefined : obterConta(contaId)));

  const [clienteId, setClienteId] = useState(existente?.clienteId ? String(existente.clienteId) : '');
  const [descricao, setDescricao] = useState(existente?.descricao ?? '');
  const [emissao, setEmissao] = useState(existente?.emissao ?? hojeISO());
  const [vencimento, setVencimento] = useState(existente?.vencimento ?? hojeISO());
  const [valor, setValor] = useState(existente ? String(existente.valor) : '');
  const [parcelas, setParcelas] = useState('1');
  const [observacoes, setObservacoes] = useState(existente?.observacoes ?? '');
  const [erro, setErro] = useState('');

  const clientes = useMemo(() => clientesData.filter((c) => c.status === 'Ativo' || String(c.id) === clienteId), [clienteId]);

  if (!novo && !existente) {
    return (
      <div className="fin-page">
        <p className="fin-msg erro" role="alert">Conta não encontrada.</p>
        <button className="fin-btn fin-btn-sec" onClick={() => navigate(VOLTAR)}>Voltar</button>
      </div>
    );
  }

  const cancelada = !!existente?.cancelada;

  const salvar = () => {
    const v = Number(valor);
    const n = Number(parcelas);
    if (!descricao.trim()) return setErro('Informe a descrição.');
    if (!(v > 0)) return setErro('Informe um valor maior que zero.');
    if (!vencimento || !emissao) return setErro('Informe a emissão e o vencimento.');
    if (vencimento < emissao) return setErro('O vencimento não pode ser anterior à emissão.');
    if (novo && !(Number.isInteger(n) && n >= 1 && n <= MAX_PARCELAS)) return setErro(`Parcelas deve ser de 1 a ${MAX_PARCELAS}.`);
    const cliente = clientesData.find((c) => String(c.id) === clienteId);
    const dados = {
      descricao: descricao.trim(), clienteId: cliente?.id ?? null, cliente: cliente?.nome ?? '',
      emissao, vencimento, valor: v, observacoes: observacoes.trim(),
    };
    const r = existente ? salvarConta(existente.id, dados) : criarContas(dados, n);
    if (!r.success) return setErro(r.error ?? 'Falha ao salvar.');
    navigate(VOLTAR);
  };

  const estornar = (indice: number) => {
    if (!existente || !window.confirm('Estornar este recebimento?')) return;
    const r = estornarRecebimento(existente.id, indice);
    if (!r.success) return setErro(r.error ?? 'Falha ao estornar.');
    setExistente(obterConta(existente.id));
    setErro('');
  };

  const cancelar = () => {
    if (!existente || !window.confirm(`Cancelar a conta nº ${existente.numero}?`)) return;
    const r = cancelarConta(existente.id);
    if (!r.success) return setErro(r.error ?? 'Falha ao cancelar.');
    setExistente(obterConta(existente.id));
    setErro('');
  };

  return (
    <div className="fin-page">
      <div className="fin-header">
        <button className="fin-back" onClick={() => navigate(VOLTAR)} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="fin-header-icon"><Banknote size={24} /></div>
        <div className="fin-header-text">
          <h1 className="fin-title">{existente ? `Conta nº ${existente.numero}` : 'Nova conta a receber'}</h1>
          <p className="fin-subtitle">{existente ? situacaoConta(existente) : 'Cliente, valor e vencimento'}</p>
        </div>
      </div>

      <div className="fin-card">
        <div className="fin-campos">
          <label className="fin-campo">Cliente
            <select value={clienteId} disabled={cancelada} onChange={(e) => setClienteId(e.target.value)}>
              <option value="">Consumidor (sem cadastro)</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label className="fin-campo">Descrição
            <input value={descricao} maxLength={120} disabled={cancelada} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Venda a prazo, serviço..." />
          </label>
          <label className="fin-campo">{novo ? 'Valor total' : 'Valor'}
            <input type="number" min="0" step="0.01" value={valor} disabled={cancelada} onChange={(e) => setValor(e.target.value)} />
          </label>
          <label className="fin-campo">Emissão
            <input type="date" value={emissao} disabled={cancelada} onChange={(e) => setEmissao(e.target.value)} />
          </label>
          <label className="fin-campo">{novo ? '1º vencimento' : 'Vencimento'}
            <input type="date" value={vencimento} disabled={cancelada} onChange={(e) => setVencimento(e.target.value)} />
          </label>
          {novo && (
            <label className="fin-campo">Parcelas (mensais)
              <input type="number" min="1" max={MAX_PARCELAS} step="1" value={parcelas} onChange={(e) => setParcelas(e.target.value)} />
            </label>
          )}
          <label className="fin-campo largo">Observações
            <textarea rows={3} maxLength={500} value={observacoes} disabled={cancelada} onChange={(e) => setObservacoes(e.target.value)} />
          </label>
        </div>

        {existente && (
          <>
            <h2>Recebimentos</h2>
            <div className="fin-scroll">
              <table className="fin-table">
                <thead><tr><th>Data</th><th>Forma</th><th className="d">Valor</th><th aria-label="Ações" /></tr></thead>
                <tbody>
                  {existente.recebimentos.map((r, i) => (
                    <tr key={i}>
                      <td>{formatarDia(r.data)}</td>
                      <td>{r.forma}</td>
                      <td className="d">{formatarMoeda(r.valor)}</td>
                      <td className="fin-acoes">
                        {!cancelada && <button className="fin-icone perigo" onClick={() => estornar(i)} aria-label="Estornar recebimento" title="Estornar"><Undo2 size={16} /></button>}
                      </td>
                    </tr>
                  ))}
                  {existente.recebimentos.length === 0 && <tr><td colSpan={4} className="fin-vazio">Nenhum recebimento lançado.</td></tr>}
                </tbody>
                <tfoot><tr><td colSpan={2}>Saldo em aberto</td><td className="d">{formatarMoeda(cancelada ? 0 : saldoConta(existente))}</td><td /></tr></tfoot>
              </table>
            </div>
            <p className="fin-msg">Recebido {formatarMoeda(valorRecebido(existente))} de {formatarMoeda(existente.valor)}. Para lançar um recebimento, use o botão Receber na listagem.</p>
          </>
        )}

        <div className="fin-rodape">
          {erro && <span className="fin-msg erro" role="alert">{erro}</span>}
          {existente && !cancelada && <button className="fin-btn fin-btn-sec" onClick={cancelar}>Cancelar conta</button>}
          <button className="fin-btn fin-btn-sec" onClick={() => navigate(VOLTAR)}>Voltar</button>
          {!cancelada && <button className="fin-btn" onClick={salvar}>{novo ? 'Gerar contas' : 'Salvar'}</button>}
        </div>
      </div>
    </div>
  );
};
