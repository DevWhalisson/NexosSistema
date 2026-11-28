import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Layers, Save } from 'lucide-react';
import { atualizarGrupo, cadastrarGrupo, ehGrupoPadrao, listarGrupos } from '../../../services/grupoStorage';
import './Grupos.css';

export const FichaGrupo: React.FC = () => {
  const navigate = useNavigate();
  const { grupoId } = useParams<{ grupoId: string }>();
  const novo = grupoId === 'novo';
  const grupo = novo ? undefined : listarGrupos().find((g) => g.codigo === grupoId);
  const [descricao, setDescricao] = useState(grupo?.descricao ?? '');
  const [erro, setErro] = useState('');

  const voltar = () => navigate('/estoque/grupos');

  if (!novo && (!grupo || ehGrupoPadrao(grupo.codigo))) {
    return (
      <div className="grupos-page">
        <p className="grupos-msg erro">
          {grupo ? 'Grupos padrão do sistema não podem ser editados.' : 'Grupo não encontrado.'}
        </p>
        <button className="grupos-btn grupos-btn-sec" onClick={voltar}>
          <ArrowLeft size={16} /> Voltar
        </button>
      </div>
    );
  }

  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    const r = novo ? cadastrarGrupo(descricao) : atualizarGrupo(grupo!.codigo, descricao);
    if (r.success) voltar();
    else setErro(r.error ?? 'Falha na operação.');
  };

  return (
    <div className="grupos-page">
      <div className="grupos-header">
        <button className="grupos-back" onClick={voltar} aria-label="Voltar">
          <ArrowLeft size={18} />
        </button>
        <div className="grupos-header-icon"><Layers size={24} /></div>
        <div>
          <h1 className="grupos-title">{novo ? 'Novo grupo' : 'Editar grupo'}</h1>
          <p className="grupos-subtitle">{novo ? 'Informe a descrição do grupo' : `Código ${grupo!.codigo}`}</p>
        </div>
      </div>

      <form className="grupos-card grupos-form" onSubmit={salvar}>
        <label htmlFor="grupo-descricao">Descrição do grupo</label>
        <div className="grupos-form-row">
          <input
            id="grupo-descricao"
            value={descricao}
            maxLength={60}
            autoFocus
            onChange={(e) => { setDescricao(e.target.value); setErro(''); }}
            placeholder="Ex.: Bebidas geladas"
          />
        </div>
        {erro && <p className="grupos-msg erro" role="alert">{erro}</p>}
        <div className="grupos-form-row">
          <button type="submit" className="grupos-btn" disabled={!descricao.trim()}>
            <Save size={16} /> Salvar
          </button>
          <button type="button" className="grupos-btn grupos-btn-sec" onClick={voltar}>Cancelar</button>
        </div>
      </form>
    </div>
  );
};
