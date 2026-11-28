import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, PackagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { listarProdutos, movimentarEstoque } from '../../../services/produtoStorage';
import { listarFornecedores } from '../../../services/fornecedorStorage';
import { listarMovimentos } from '../../../services/movimentoEstoqueStorage';
import { formatarMoeda, formatarNumero } from '../../../utils/produtoForm';
import '../EstoqueTelas.css';

export interface ItemNota {
  produtoId: number;
  quantidade: number;
  custo: number;
}

const NATUREZAS = [
  'Compra para revenda',
  'Compra para uso e consumo',
  'Devolução de venda',
  'Bonificação / brinde',
  'Outras entradas',
];

const hoje = () => new Date().toISOString().slice(0, 10);
const num = (v: string) => Number(v.replace(',', '.'));

/** Dados vindos da importação de XML (já casados com fornecedor e produtos cadastrados). */
export interface PreenchimentoNota {
  fornecedorId: string;
  numero: string;
  serie: string;
  chave: string;
  emissao: string;
  itens: ItemNota[];
  frete: string;
  despesas: string;
  desconto: string;
  avisos: string[];
}

export const EntradaNotaForm: React.FC = () => {
  const navigate = useNavigate();
  const pre = useLocation().state as PreenchimentoNota | null;
  const produtos = useMemo(
    () => listarProdutos().filter((p) => p.ativo && p.controlarEstoque).sort((a, b) => a.descricao.localeCompare(b.descricao)),
    []
  );
  const fornecedores = useMemo(
    () => listarFornecedores().filter((f) => f.status === 'Ativo').sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial)),
    []
  );

  // Cabeçalho da nota
  const [fornecedorId, setFornecedorId] = useState(pre?.fornecedorId ?? '');
  const [numero, setNumero] = useState(pre?.numero ?? '');
  const [serie, setSerie] = useState(pre?.serie ?? '');
  const [chave, setChave] = useState(pre?.chave ?? '');
  const [emissao, setEmissao] = useState(pre?.emissao ?? '');
  const [entrada, setEntrada] = useState(hoje());
  const [natureza, setNatureza] = useState(NATUREZAS[0]);
  // Itens
  const [itens, setItens] = useState<ItemNota[]>(pre?.itens ?? []);
  const [novoProduto, setNovoProduto] = useState('');
  const [novaQtd, setNovaQtd] = useState('');
  const [novoCusto, setNovoCusto] = useState('');
  // Totais
  const [frete, setFrete] = useState(pre?.frete ?? '');
  const [despesas, setDespesas] = useState(pre?.despesas ?? '');
  const [desconto, setDesconto] = useState(pre?.desconto ?? '');
  const [observacao, setObservacao] = useState('');
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(
    pre?.avisos.length ? { texto: pre.avisos.join(' '), erro: true } : null
  );

  const subtotal = itens.reduce((s, i) => s + i.quantidade * i.custo, 0);
  const ajuste = (num(frete) || 0) + (num(despesas) || 0) - (num(desconto) || 0);
  const total = subtotal + ajuste;
  // Frete, despesas e desconto entram no custo dos itens, proporcionalmente ao valor de cada um.
  const fator = subtotal > 0 && total > 0 ? total / subtotal : 1;

  const produtoPorId = (id: number) => produtos.find((p) => p.id === id);

  const adicionarItem = () => {
    const qtd = num(novaQtd);
    const custo = novoCusto.trim() ? num(novoCusto) : 0;
    if (!novoProduto) return setMensagem({ texto: 'Selecione o produto.', erro: true });
    if (!(qtd > 0)) return setMensagem({ texto: 'Informe uma quantidade maior que zero.', erro: true });
    if (!(custo >= 0)) return setMensagem({ texto: 'O custo não pode ser negativo.', erro: true });
    if (itens.some((i) => i.produtoId === Number(novoProduto))) {
      return setMensagem({ texto: 'Produto já incluído na nota. Remova o item para alterá-lo.', erro: true });
    }
    setItens([...itens, { produtoId: Number(novoProduto), quantidade: qtd, custo }]);
    setNovoProduto('');
    setNovaQtd('');
    setNovoCusto('');
    setMensagem(null);
  };

  const limpar = () => {
    setFornecedorId(''); setNumero(''); setSerie(''); setChave(''); setEmissao('');
    setEntrada(hoje()); setNatureza(NATUREZAS[0]); setItens([]);
    setNovoProduto(''); setNovaQtd(''); setNovoCusto('');
    setFrete(''); setDespesas(''); setDesconto(''); setObservacao('');
  };

  const confirmar = (e: React.FormEvent) => {
    e.preventDefault();
    const fornecedor = fornecedores.find((f) => String(f.id) === fornecedorId);
    const chaveLimpa = chave.replace(/\D/g, '');
    if (!fornecedor) return setMensagem({ texto: 'Selecione o fornecedor.', erro: true });
    if (!numero.trim()) return setMensagem({ texto: 'Informe o número da nota.', erro: true });
    if (chave.trim() && chaveLimpa.length !== 44) {
      return setMensagem({ texto: 'A chave de acesso deve ter 44 dígitos.', erro: true });
    }
    if (itens.length === 0) return setMensagem({ texto: 'Inclua ao menos um item.', erro: true });
    if (total < 0) return setMensagem({ texto: 'O desconto não pode ser maior que o valor da nota.', erro: true });

    const documento = `NF ${numero.trim()}${serie.trim() ? `/${serie.trim()}` : ''} - ${fornecedor.codigo}`;
    if (listarMovimentos().some((m) => m.tipo === 'ENTRADA' && m.documento === documento)) {
      return setMensagem({ texto: `A nota ${documento} já foi lançada.`, erro: true });
    }

    const motivo = [natureza, `Entrada em ${entrada.split('-').reverse().join('/')}`, observacao.trim()]
      .filter(Boolean)
      .join(' | ');
    let lancados = 0;
    for (const item of itens) {
      const r = movimentarEstoque({
        produtoId: item.produtoId,
        tipo: 'ENTRADA',
        quantidade: item.quantidade,
        custoUnitario: item.custo * fator,
        documento,
        motivo,
      });
      if (!r.success) {
        const nome = produtoPorId(item.produtoId)?.descricao ?? `Produto ${item.produtoId}`;
        const parcial = lancados > 0 ? ` ${lancados} item(ns) anterior(es) já foram lançados.` : '';
        return setMensagem({ texto: `Falha no item "${nome}": ${r.error}${parcial}`, erro: true });
      }
      lancados += 1;
    }
    navigate('/estoque/entradas', { state: `Nota ${documento} lançada com ${lancados} item(ns).` });
  };

  const podeConfirmar = fornecedorId && numero.trim() && itens.length > 0;

  return (
    <div className="est-page">
      <div className="est-header">
        <button className="est-back" onClick={() => navigate('/estoque/entradas')} aria-label="Voltar">
          <ArrowLeft size={18} />
        </button>
        <div className="est-header-icon"><PackagePlus size={24} /></div>
        <div className="est-header-text">
          <h1 className="est-title">Entrada de nota</h1>
          <p className="est-subtitle">Lance a nota fiscal de compra e atualize o estoque e o custo</p>
        </div>
      </div>

      {mensagem && (
        <p className={`est-msg ${mensagem.erro ? 'erro' : 'ok'}`} role={mensagem.erro ? 'alert' : 'status'}>
          {mensagem.texto}
        </p>
      )}

      <form onSubmit={confirmar} className="est-page">
        <section className="est-card">
          <h2 className="est-section">Dados da nota</h2>
          <div className="est-grid">
            <label className="est-field est-wide">
              Fornecedor
              <select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} required>
                <option value="">Selecione o fornecedor</option>
                {fornecedores.map((f) => (
                  <option key={f.id} value={f.id}>{f.codigo} - {f.razaoSocial}</option>
                ))}
              </select>
            </label>
            <label className="est-field">
              Nº da nota
              <input value={numero} maxLength={9} onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))} inputMode="numeric" required />
            </label>
            <label className="est-field">
              Série
              <input value={serie} maxLength={3} onChange={(e) => setSerie(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
            </label>
            <label className="est-field">
              Data de emissão
              <input type="date" value={emissao} max={hoje()} onChange={(e) => setEmissao(e.target.value)} />
            </label>
            <label className="est-field">
              Data de entrada
              <input type="date" value={entrada} max={hoje()} onChange={(e) => setEntrada(e.target.value)} required />
            </label>
            <label className="est-field">
              Natureza da operação
              <select value={natureza} onChange={(e) => setNatureza(e.target.value)}>
                {NATUREZAS.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <label className="est-field est-wide">
              Chave de acesso (NF-e)
              <input value={chave} maxLength={54} onChange={(e) => setChave(e.target.value)} placeholder="44 dígitos - opcional" inputMode="numeric" />
            </label>
          </div>
        </section>

        <section className="est-card">
          <h2 className="est-section">Itens da nota</h2>
          <div className="est-additem">
            <label className="est-field">
              Produto
              <select value={novoProduto} onChange={(e) => setNovoProduto(e.target.value)}>
                <option value="">Selecione o produto</option>
                {produtos.map((p) => (
                  <option key={p.id} value={p.id}>{p.codigo} - {p.descricao}</option>
                ))}
              </select>
            </label>
            <label className="est-field">
              Quantidade
              <input type="number" inputMode="decimal" step="any" min="0" value={novaQtd} onChange={(e) => setNovaQtd(e.target.value)} />
            </label>
            <label className="est-field">
              Custo unitário (R$)
              <input type="number" inputMode="decimal" step="0.01" min="0" value={novoCusto} onChange={(e) => setNovoCusto(e.target.value)} />
            </label>
            <button type="button" className="est-btn est-btn-sec" onClick={adicionarItem}>
              <Plus size={16} /> Adicionar
            </button>
          </div>

          <div className="est-scroll">
            <table className="est-table">
              <thead>
                <tr>
                  <th>Código</th><th>Produto</th><th>Un.</th>
                  <th className="est-num">Qtd.</th><th className="est-num">Custo unit.</th>
                  <th className="est-num">Total</th><th aria-label="Remover" />
                </tr>
              </thead>
              <tbody>
                {itens.map((i) => {
                  const p = produtoPorId(i.produtoId);
                  return (
                    <tr key={i.produtoId}>
                      <td>{p?.codigo}</td>
                      <td>{p?.descricao}</td>
                      <td>{p?.unidadeMedida}</td>
                      <td className="est-num">{formatarNumero(i.quantidade, 3)}</td>
                      <td className="est-num">{formatarMoeda(i.custo)}</td>
                      <td className="est-num">{formatarMoeda(i.quantidade * i.custo)}</td>
                      <td className="est-num">
                        <button
                          type="button"
                          className="est-icon-del"
                          onClick={() => setItens(itens.filter((x) => x.produtoId !== i.produtoId))}
                          aria-label={`Remover ${p?.descricao ?? 'item'}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {itens.length === 0 && (
                  <tr><td colSpan={7} className="est-empty">Nenhum item incluído.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="est-card">
          <h2 className="est-section">Totais</h2>
          <div className="est-grid">
            <label className="est-field">
              Frete (R$)
              <input type="number" inputMode="decimal" step="0.01" min="0" value={frete} onChange={(e) => setFrete(e.target.value)} />
            </label>
            <label className="est-field">
              Outras despesas (R$)
              <input type="number" inputMode="decimal" step="0.01" min="0" value={despesas} onChange={(e) => setDespesas(e.target.value)} />
            </label>
            <label className="est-field">
              Desconto (R$)
              <input type="number" inputMode="decimal" step="0.01" min="0" value={desconto} onChange={(e) => setDesconto(e.target.value)} />
            </label>
            <label className="est-field est-wide">
              Observações
              <input value={observacao} maxLength={200} onChange={(e) => setObservacao(e.target.value)} placeholder="Opcional" />
            </label>
          </div>
          <div className="est-resumo">
            <span>Total dos itens<b>{formatarMoeda(subtotal)}</b></span>
            <span>Frete, despesas e desconto<b>{formatarMoeda(ajuste)}</b></span>
            <span>Total da nota<b>{formatarMoeda(total)}</b></span>
          </div>
          <p className="est-hint">Frete, despesas e desconto são rateados no custo dos itens, proporcionalmente ao valor de cada um.</p>
          <div className="est-actions">
            <button type="submit" className="est-btn" disabled={!podeConfirmar}>
              <Save size={16} /> Confirmar entrada
            </button>
            <button type="button" className="est-btn est-btn-sec" onClick={() => { limpar(); setMensagem(null); }}>
              Limpar
            </button>
          </div>
        </section>
      </form>
    </div>
  );
};
