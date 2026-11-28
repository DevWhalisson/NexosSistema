import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { excluirOrcamento, listarOrcamentos, orcamentoVencido, totalOrcamento } from '../../../services/orcamentoStorage';
import { formatarMoeda } from '../../../utils/produtoForm';
import './Orcamentos.css';

const formatarDia = (iso: string) => iso.split('-').reverse().join('/');

export const Orcamentos: React.FC = () => {
  const navigate = useNavigate();
  const [lista, setLista] = useState(() => listarOrcamentos());
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return lista.filter((o) => !t || String(o.numero) === t || o.cliente.toLowerCase().includes(t));
  }, [lista, busca]);

  const excluir = (id: string, numero: number) => {
    if (!window.confirm(`Excluir o orçamento nº ${numero}?`)) return;
    const r = excluirOrcamento(id);
    setErro(r.success ? '' : r.error ?? 'Falha na operação.');
    if (r.success) setLista(listarOrcamentos());
  };

  return (
    <div className="orc-page">
      <div className="orc-header">
        <button className="orc-back" onClick={() => navigate('/fiscal')} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="orc-header-icon"><FileText size={24} /></div>
        <div className="orc-header-text">
          <h1 className="orc-title">Orçamentos</h1>
          <p className="orc-subtitle">Propostas de venda para clientes</p>
        </div>
        <button className="orc-btn" onClick={() => navigate('/fiscal/orcamentos/novo')}><Plus size={16} /> Novo orçamento</button>
      </div>

      {erro && <p className="orc-msg erro" role="alert">{erro}</p>}

      <div className="orc-card">
        <label className="orc-busca">
          <Search size={16} />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Número ou cliente" aria-label="Buscar orçamento" />
        </label>
        <div className="orc-scroll">
          <table className="orc-table">
            <thead>
              <tr><th>Nº</th><th>Data</th><th>Validade</th><th>Cliente</th><th>Itens</th><th>Situação</th><th className="d">Total</th><th aria-label="Ações" /></tr>
            </thead>
            <tbody>
              {filtrados.map((o) => {
                const situacao = orcamentoVencido(o) ? 'Vencido' : o.situacao;
                return (
                  <tr key={o.id}>
                    <td>{o.numero}</td>
                    <td>{new Date(o.data).toLocaleDateString('pt-BR')}</td>
                    <td>{formatarDia(o.validade)}</td>
                    <td>{o.cliente || 'Consumidor'}</td>
                    <td>{o.itens.length}</td>
                    <td><span className={`orc-situacao orc-${situacao.toLowerCase()}`}>{situacao}</span></td>
                    <td className="d">{formatarMoeda(totalOrcamento(o))}</td>
                    <td className="orc-acoes">
                      <button className="orc-edit" onClick={() => navigate(`/fiscal/orcamentos/${o.id}`)} aria-label={`Editar orçamento ${o.numero}`}><Pencil size={16} /></button>
                      <button className="orc-del" onClick={() => excluir(o.id, o.numero)} aria-label={`Excluir orçamento ${o.numero}`}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                );
              })}
              {filtrados.length === 0 && (
                <tr><td colSpan={8} className="orc-vazio">{lista.length ? 'Nenhum orçamento encontrado.' : 'Nenhum orçamento criado ainda.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
