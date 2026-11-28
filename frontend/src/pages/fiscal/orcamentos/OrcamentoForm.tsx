import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Plus, Search, Trash2 } from 'lucide-react';
import { clientesData } from '../../../data/clientes';
import { listarProdutos } from '../../../services/produtoStorage';
import {
  hojeISO, obterOrcamento, salvarOrcamento, SITUACOES_ORCAMENTO, totalItemOrcamento, totalOrcamento,
  type ItemOrcamento, type SituacaoOrcamento,
} from '../../../services/orcamentoStorage';
import { obterUsuarioAtual } from '../../../utils/produtoPermissoes';
import { formatarMoeda } from '../../../utils/produtoForm';
import type { Produto } from '../../../types';
import './Orcamentos.css';

const validadePadrao = () => new Date(Date.now() + 15 * 86400000).toLocaleDateString('sv-SE'); // hoje + 15 dias
const LIMITE_OBSERVACOES = 500;

export const OrcamentoForm: React.FC = () => {
  const navigate = useNavigate();
  const { orcamentoId } = useParams<{ orcamentoId: string }>();
  const existente = useMemo(() => (orcamentoId && orcamentoId !== 'novo' ? obterOrcamento(orcamentoId) : undefined), [orcamentoId]);
  const naoEncontrado = !!orcamentoId && orcamentoId !== 'novo' && !existente;

  const [clienteId, setClienteId] = useState(existente?.clienteId ? String(existente.clienteId) : '');
  const [validade, setValidade] = useState(existente?.validade ?? validadePadrao());
  const [situacao, setSituacao] = useState<SituacaoOrcamento>(existente?.situacao ?? 'Aberto');
  const [itens, setItens] = useState<ItemOrcamento[]>(existente?.itens ?? []);
  const [observacoes, setObservacoes] = useState(existente?.observacoes ?? '');
  const [busca, setBusca] = useState('');
  const [opcoes, setOpcoes] = useState<Produto[]>([]);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');

  const clientes = useMemo(() => clientesData.filter((c) => c.status === 'Ativo' || String(c.id) === clienteId), [clienteId]);
  const produtos = useMemo(() => listarProdutos().filter((p) => p.ativo), []);
  const total = totalOrcamento({ itens });

  const incluir = (p: Produto) => {
    const i = itens.findIndex((it) => it.produtoId === p.id);
    setItens(i >= 0
      ? itens.map((it, n) => (n === i ? { ...it, quantidade: it.quantidade + 1 } : it))
      : [...itens, { produtoId: p.id, codigo: p.codigo, descricao: p.descricao, unidade: p.unidadeVenda, quantidade: 1, preco: p.preco, desconto: 0 }]);
    setOpcoes([]); setBusca(''); setAviso('');
  };

  const buscar = () => {
    const t = busca.trim().toLowerCase();
    if (!t) return;
    const exatos = produtos.filter((p) => p.codigo.toLowerCase() === t || (p.codigoBarras && p.codigoBarras === t));
    const achados = exatos.length ? exatos : produtos.filter((p) => p.descricao.toLowerCase().includes(t));
    if (achados.length === 0) return setAviso('Produto não encontrado.');
    if (achados.length === 1) return incluir(achados[0]);
    setOpcoes(achados.slice(0, 8));
    setAviso(`${achados.length} produtos encontrados. Escolha um.`);
  };

  const alterar = (idx: number, campo: 'quantidade' | 'desconto', valor: string) =>
    setItens(itens.map((it, n) => (n === idx ? { ...it, [campo]: Number(valor) || 0 } : it)));

  const salvar = () => {
    if (itens.length === 0) return setErro('Adicione ao menos um produto.');
    if (itens.some((i) => !(i.quantidade > 0))) return setErro('A quantidade de cada item deve ser maior que zero.');
    if (itens.some((i) => i.desconto < 0 || i.desconto > i.quantidade * i.preco)) return setErro('O desconto de um item não pode ser negativo nem passar do valor do item.');
    if (!validade) return setErro('Informe a validade do orçamento.');
    const cliente = clientesData.find((c) => String(c.id) === clienteId);
    const r = salvarOrcamento({
      id: existente?.id, validade, situacao, itens, observacoes: observacoes.trim(),
      clienteId: cliente?.id ?? null, cliente: cliente?.nome ?? '', operador: existente?.operador ?? obterUsuarioAtual()?.nome ?? 'Sistema',
    });
    if (!r.success) return setErro(r.error ?? 'Falha ao salvar.');
    navigate('/fiscal/orcamentos');
  };

  if (naoEncontrado) {
    return (
      <div className="orc-page">
        <p className="orc-msg erro" role="alert">Orçamento não encontrado.</p>
        <button className="orc-btn orc-btn-sec" onClick={() => navigate('/fiscal/orcamentos')}>Voltar</button>
      </div>
    );
  }

  return (
    <div className="orc-page">
      <div className="orc-header">
        <button className="orc-back" onClick={() => navigate('/fiscal/orcamentos')} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="orc-header-icon"><FileText size={24} /></div>
        <div className="orc-header-text">
          <h1 className="orc-title">{existente ? `Orçamento nº ${existente.numero}` : 'Novo orçamento'}</h1>
          <p className="orc-subtitle">Dados do cliente, produtos e validade</p>
        </div>
      </div>

      <div className="orc-card orc-form">
        <div className="orc-campos">
          <label className="orc-campo">Cliente
            <select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
              <option value="">Consumidor (sem cadastro)</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label className="orc-campo">Válido até
            <input type="date" value={validade} min={existente ? undefined : hojeISO()} onChange={(e) => setValidade(e.target.value)} />
          </label>
          <label className="orc-campo">Situação
            <select value={situacao} onChange={(e) => setSituacao(e.target.value as SituacaoOrcamento)}>
              {SITUACOES_ORCAMENTO.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>

        <div className="orc-add">
          <label className="orc-busca">
            <Search size={16} />
            <input
              value={busca}
              onChange={(e) => { setBusca(e.target.value); setOpcoes([]); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } }}
              placeholder="Código, barras ou descrição do produto (Enter)"
              aria-label="Buscar produto"
            />
          </label>
          <button className="orc-btn" onClick={buscar}><Plus size={16} /> Adicionar</button>
          {opcoes.length > 0 && (
            <ul className="orc-opcoes">
              {opcoes.map((p) => (
                <li key={p.id}><button onClick={() => incluir(p)}><span>{p.codigo} - {p.descricao}</span><b>{formatarMoeda(p.preco)}</b></button></li>
              ))}
            </ul>
          )}
        </div>
        {aviso && <p className="orc-msg">{aviso}</p>}

        <div className="orc-scroll">
          <table className="orc-table">
            <thead>
              <tr><th>Produto</th><th>Un.</th><th className="d">Qtd.</th><th className="d">Preço unit.</th><th className="d">Desconto (R$)</th><th className="d">Total</th><th aria-label="Ações" /></tr>
            </thead>
            <tbody>
              {itens.map((i, idx) => (
                <tr key={i.produtoId}>
                  <td>{i.codigo} - {i.descricao}</td>
                  <td>{i.unidade}</td>
                  <td className="d"><input type="number" min="0" step="any" value={i.quantidade} onChange={(e) => alterar(idx, 'quantidade', e.target.value)} aria-label={`Quantidade de ${i.descricao}`} /></td>
                  <td className="d">{formatarMoeda(i.preco)}</td>
                  <td className="d"><input type="number" min="0" step="any" value={i.desconto} onChange={(e) => alterar(idx, 'desconto', e.target.value)} aria-label={`Desconto de ${i.descricao}`} /></td>
                  <td className="d">{formatarMoeda(totalItemOrcamento(i))}</td>
                  <td className="orc-acoes"><button className="orc-del" onClick={() => setItens(itens.filter((_, n) => n !== idx))} aria-label={`Remover ${i.descricao}`}><Trash2 size={16} /></button></td>
                </tr>
              ))}
              {itens.length === 0 && <tr><td colSpan={7} className="orc-vazio">Nenhum produto adicionado.</td></tr>}
            </tbody>
          </table>
        </div>

        <label className="orc-campo">Observações
          <textarea rows={3} maxLength={LIMITE_OBSERVACOES} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Condições, prazo de entrega, etc." />
        </label>

        <div className="orc-rodape">
          <strong className="orc-total">Total {formatarMoeda(total)}</strong>
          <div className="orc-rodape-acoes">
            {erro && <span className="orc-msg erro" role="alert">{erro}</span>}
            <button className="orc-btn orc-btn-sec" onClick={() => navigate('/fiscal/orcamentos')}>Cancelar</button>
            <button className="orc-btn" onClick={salvar}>Salvar orçamento</button>
          </div>
        </div>
      </div>
    </div>
  );
};
