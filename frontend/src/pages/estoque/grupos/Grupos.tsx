import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Layers, Pencil } from 'lucide-react';
import { ehGrupoPadrao, excluirGrupo, listarGrupos } from '../../../services/grupoStorage';
import './Grupos.css';

export const Grupos: React.FC = () => {
  const navigate = useNavigate();
  const [grupos, setGrupos] = useState(() => listarGrupos());
  const [erro, setErro] = useState('');

  const excluir = (codigo: string, nome: string) => {
    if (!window.confirm(`Excluir o grupo "${nome}"?`)) return;
    const r = excluirGrupo(codigo);
    setErro(r.success ? '' : r.error ?? 'Falha na operação.');
    if (r.success) setGrupos(listarGrupos());
  };

  return (
    <div className="grupos-page">
      <div className="grupos-header">
        <button className="grupos-back" onClick={() => navigate('/estoque')} aria-label="Voltar">
          <ArrowLeft size={18} />
        </button>
        <div className="grupos-header-icon"><Layers size={24} /></div>
        <div className="grupos-header-text">
          <h1 className="grupos-title">Grupos</h1>
          <p className="grupos-subtitle">Grupos usados na classificação dos produtos</p>
        </div>
        <button className="grupos-btn" onClick={() => navigate('/estoque/grupos/novo')}>
          <Plus size={16} /> Novo grupo
        </button>
      </div>

      {erro && <p className="grupos-msg erro" role="alert">{erro}</p>}

      <div className="grupos-card">
        <table className="grupos-table">
          <thead>
            <tr><th>Descrição</th><th aria-label="Ações" /></tr>
          </thead>
          <tbody>
            {grupos.map((g) => (
              <tr key={g.codigo}>
                <td>{g.descricao}</td>
                <td className="grupos-acoes">
                  {!ehGrupoPadrao(g.codigo) && (
                    <>
                      <button
                        className="grupos-edit"
                        onClick={() => navigate(`/estoque/grupos/${g.codigo}`)}
                        aria-label={`Editar ${g.descricao}`}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="grupos-del"
                        onClick={() => excluir(g.codigo, g.descricao)}
                        aria-label={`Excluir ${g.descricao}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
