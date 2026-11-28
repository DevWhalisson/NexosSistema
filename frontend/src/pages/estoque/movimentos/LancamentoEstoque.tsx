import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck, PackageMinus, Save } from 'lucide-react';
import { listarProdutos, movimentarEstoque } from '../../../services/produtoStorage';
import type { TipoMovimento } from '../../../services/movimentoEstoqueStorage';
import { formatarNumero } from '../../../utils/produtoForm';
import '../EstoqueTelas.css';

type TipoLancamento = Exclude<TipoMovimento, 'ENTRADA'>;

const CONFIG: Record<TipoLancamento, { titulo: string; subtitulo: string; icone: React.ReactNode; rotuloQtd: string }> = {
  SAIDA: {
    titulo: 'Saída de estoque',
    subtitulo: 'Baixa por consumo interno, perda, avaria ou devolução',
    icone: <PackageMinus size={24} />,
    rotuloQtd: 'Quantidade',
  },
  AJUSTE: {
    titulo: 'Balanço de estoque',
    subtitulo: 'Corrija o saldo com base na contagem física',
    icone: <ClipboardCheck size={24} />,
    rotuloQtd: 'Saldo contado',
  },
};

const MOTIVOS_SAIDA = [
  'Consumo interno',
  'Perda / quebra',
  'Avaria',
  'Produto vencido',
  'Devolução ao fornecedor',
  'Outros',
];

export const LancamentoEstoque: React.FC<{ tipo: TipoLancamento }> = ({ tipo }) => {
  const navigate = useNavigate();
  const cfg = CONFIG[tipo];
  const [produtos, setProdutos] = useState(() => listarProdutos());
  const [produtoId, setProdutoId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [documento, setDocumento] = useState('');
  const [motivoSaida, setMotivoSaida] = useState(MOTIVOS_SAIDA[0]);
  const [observacao, setObservacao] = useState('');
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);

  // shortcut: select simples com todos os produtos; trocar por busca quando o catálogo crescer.
  const opcoes = useMemo(
    () =>
      produtos
        .filter((p) => p.ativo && p.controlarEstoque)
        .sort((a, b) => a.descricao.localeCompare(b.descricao)),
    [produtos]
  );
  const produto = opcoes.find((p) => String(p.id) === produtoId);
  const qtd = Number(quantidade.replace(',', '.'));
  const qtdValida = quantidade.trim() !== '' && !Number.isNaN(qtd);
  const saldoApos = !produto || !qtdValida ? null
    : tipo === 'SAIDA' ? produto.quantidade - qtd
    : qtd;

  const limpar = () => {
    setQuantidade('');
    setDocumento('');
    setObservacao('');
  };

  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    const obs = observacao.trim();
    const motivo =
      tipo === 'SAIDA' ? (obs ? `${motivoSaida} - ${obs}` : motivoSaida) : obs;
    const r = movimentarEstoque({
      produtoId: Number(produtoId),
      tipo,
      quantidade: qtd,
      documento,
      motivo,
    });
    if (r.success) {
      setMensagem({ texto: 'Lançamento registrado com sucesso.', erro: false });
      setProdutos(listarProdutos());
      limpar();
    } else {
      setMensagem({ texto: r.error ?? 'Falha ao registrar.', erro: true });
    }
  };

  return (
    <div className="est-page">
      <div className="est-header">
        <button className="est-back" onClick={() => navigate('/estoque')} aria-label="Voltar">
          <ArrowLeft size={18} />
        </button>
        <div className="est-header-icon">{cfg.icone}</div>
        <div className="est-header-text">
          <h1 className="est-title">{cfg.titulo}</h1>
          <p className="est-subtitle">{cfg.subtitulo}</p>
        </div>
      </div>

      {mensagem && (
        <p className={`est-msg ${mensagem.erro ? 'erro' : 'ok'}`} role={mensagem.erro ? 'alert' : 'status'}>
          {mensagem.texto}
        </p>
      )}

      <form className="est-card" onSubmit={salvar}>
        <div className="est-grid">
          <label className="est-field est-wide">
            Produto
            <select
              value={produtoId}
              onChange={(e) => { setProdutoId(e.target.value); setMensagem(null); }}
              required
            >
              <option value="">Selecione o produto</option>
              {opcoes.map((p) => (
                <option key={p.id} value={p.id}>{p.codigo} - {p.descricao}</option>
              ))}
            </select>
          </label>

          <label className="est-field">
            {cfg.rotuloQtd}{produto ? ` (${produto.unidadeMedida})` : ''}
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              required
            />
          </label>

          {tipo === 'SAIDA' && (
            <>
              <label className="est-field">
                Motivo
                <select value={motivoSaida} onChange={(e) => setMotivoSaida(e.target.value)}>
                  {MOTIVOS_SAIDA.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
              <label className="est-field">
                Documento
                <input value={documento} maxLength={30} onChange={(e) => setDocumento(e.target.value)} placeholder="Opcional" />
              </label>
            </>
          )}

          <label className="est-field est-wide">
            {tipo === 'AJUSTE' ? 'Motivo do ajuste' : 'Observação'}
            <input
              value={observacao}
              maxLength={200}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder={tipo === 'AJUSTE' ? 'Ex.: Balanço mensal' : 'Opcional'}
              required={tipo === 'AJUSTE'}
            />
          </label>
        </div>

        {produto && (
          <div className="est-resumo">
            <span>Saldo atual<b>{formatarNumero(produto.quantidade, 3)} {produto.unidadeMedida}</b></span>
            {saldoApos !== null && (
              <span>Saldo após o lançamento<b>{formatarNumero(saldoApos, 3)} {produto.unidadeMedida}</b></span>
            )}
            <span>Estoque mínimo<b>{formatarNumero(produto.quantidadeMinima, 3)}</b></span>
          </div>
        )}

        <div className="est-actions">
          <button type="submit" className="est-btn" disabled={!produto || !qtdValida}>
            <Save size={16} /> Registrar
          </button>
          <button type="button" className="est-btn est-btn-sec" onClick={() => { limpar(); setProdutoId(''); setMensagem(null); }}>
            Limpar
          </button>
        </div>
      </form>
    </div>
  );
};
