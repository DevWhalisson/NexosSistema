import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileCheck, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { excluirNfe, listarNfes, totalNfe } from '../../../services/nfeStorage';
import { formatarMoeda } from '../../../utils/produtoForm';
import '../orcamentos/Orcamentos.css';
import './Nfe.css';

export const Nfe: React.FC = () => {
  const navigate = useNavigate();
  const [lista, setLista] = useState(() => listarNfes());
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return lista.filter((n) => !t || String(n.numero) === t || n.destinatario.toLowerCase().includes(t));
  }, [lista, busca]);

  const excluir = (id: string, numero: number) => {
    if (!window.confirm(`Excluir a NF-e nº ${numero}?`)) return;
    const r = excluirNfe(id);
    setErro(r.success ? '' : r.error ?? 'Falha na operação.');
    if (r.success) setLista(listarNfes());
  };

  return (
    <div className="orc-page">
      <div className="orc-header">
        <button className="orc-back" onClick={() => navigate('/fiscal')} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="orc-header-icon"><FileCheck size={24} /></div>
        <div className="orc-header-text">
          <h1 className="orc-title">Emissão de NF-e</h1>
          <p className="orc-subtitle">Notas fiscais eletrônicas cadastradas</p>
        </div>
        <button className="orc-btn" onClick={() => navigate('/fiscal/nfe/nova')}><Plus size={16} /> Adicionar NF-e</button>
      </div>

      {erro && <p className="orc-msg erro" role="alert">{erro}</p>}

      <div className="orc-card">
        <label className="orc-busca">
          <Search size={16} />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Número ou destinatário" aria-label="Buscar NF-e" />
        </label>
        <div className="orc-scroll">
          <table className="orc-table">
            <thead>
              <tr><th>Nº</th><th>Data</th><th>Destinatário</th><th>Natureza da operação</th><th>CFOP</th><th>Situação</th><th className="d">Total</th><th aria-label="Ações" /></tr>
            </thead>
            <tbody>
              {filtradas.map((n) => (
                <tr key={n.id}>
                  <td>{n.numero}</td>
                  <td>{new Date(n.data).toLocaleDateString('pt-BR')}</td>
                  <td>{n.destinatario}</td>
                  <td>{n.naturezaOperacao}</td>
                  <td>{n.cfop}</td>
                  <td><span className={`orc-situacao orc-${n.situacao.toLowerCase().replace(' ', '-')}`}>{n.situacao}</span></td>
                  <td className="d">{formatarMoeda(totalNfe(n))}</td>
                  <td className="orc-acoes">
                    <button className="orc-edit" onClick={() => navigate(`/fiscal/nfe/${n.id}`)} aria-label={`Editar NF-e ${n.numero}`}><Pencil size={16} /></button>
                    <button className="orc-del" onClick={() => excluir(n.id, n.numero)} aria-label={`Excluir NF-e ${n.numero}`}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
              {filtradas.length === 0 && (
                <tr><td colSpan={8} className="orc-vazio">{lista.length ? 'Nenhuma NF-e encontrada.' : 'Nenhuma NF-e cadastrada ainda.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
