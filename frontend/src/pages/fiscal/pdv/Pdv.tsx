import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleDollarSign, FileText, ListChecks, LogOut, Pause, Search, Trash2, User, XCircle } from 'lucide-react';
import { listarProdutos } from '../../../services/produtoStorage';
import { obterUsuarioAtual } from '../../../utils/produtoPermissoes';
import { formatarMoeda, formatarNumero } from '../../../utils/produtoForm';
import type { Cliente, Produto } from '../../../types';
import {
  ModalAjusteItem, ModalClientes, ModalConfirmar, ModalImprimir, ModalListagem, ModalObservacoes, ModalPagamento, totalVenda, valorItem,
  type Fechamento, type ItemVenda, type TipoFinalizacao, type Venda,
} from './PdvModais';
import { imprimirVenda } from './pdvImpressao';
import { registrarVenda } from '../../../services/vendaStorage';
import './Pdv.css';

type Modal = 'clientes' | 'observacoes' | 'listagem' | 'ajuste' | 'pagamento' | 'imprimir' | 'confirmar' | null;
interface Confirmacao { titulo: string; mensagem: string; rotulo: string; acao: () => void }

export const Pdv: React.FC = () => {
  const navigate = useNavigate();
  const buscaRef = useRef<HTMLInputElement>(null);
  const qtdRef = useRef<HTMLInputElement>(null);
  const [itens, setItens] = useState<ItemVenda[]>([]);
  const [espera, setEspera] = useState<Venda[]>([]);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [observacoes, setObservacoes] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [ajusteItem, setAjusteItem] = useState<{ idx: number; tipo: 'acrescimo' | 'desconto' } | null>(null);
  const [finalizadas, setFinalizadas] = useState<Venda[]>([]);
  const [ultima, setUltima] = useState<Venda | null>(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [sel, setSel] = useState(-1);
  const [busca, setBusca] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [opcoes, setOpcoes] = useState<Produto[]>([]);
  const [opcaoSel, setOpcaoSel] = useState(0);
  const [aviso, setAviso] = useState('');
  const operador = useMemo(() => obterUsuarioAtual()?.nome ?? 'Sistema', []);
  const agora = useMemo(() => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), []);
  const produtos = useMemo(
    () => listarProdutos().filter((p) => p.ativo && p.permitirVenda && p.exibirPdv),
    []
  );

  // O PDV abre em uma guia própria do navegador, com o nome "PDV".
  useEffect(() => {
    const tituloAnterior = document.title;
    document.title = 'PDV';
    return () => { document.title = tituloAnterior; };
  }, []);

  // Fecha a guia aberta pelo sistema; se o navegador não permitir, volta ao módulo Fiscal.
  const sair = () => {
    if (itens.length > 0) return setAviso('Há uma venda em andamento. Finalize ou cancele a venda antes de sair.');
    window.close();
    navigate('/fiscal');
  };

  useEffect(() => { if (!modal) buscaRef.current?.focus(); }, [itens.length, opcoes.length, espera.length, modal]);

  const emVenda = itens.length > 0;
  const atual = itens[sel] ?? itens[itens.length - 1];
  const total = totalVenda(itens);
  const qtdNum = Number(quantidade.replace(',', '.'));

  const incluir = (produto: Produto, qtd: number) => {
    setItens([...itens, { produto, quantidade: qtd, ajuste: 0 }]);
    setSel(itens.length);
    setOpcoes([]);
    setBusca('');
    setQuantidade('1');
    setAviso('');
  };

  const buscar = () => {
    const texto = busca.trim();
    if (!texto) return;
    if (!(qtdNum > 0)) return setAviso('Quantidade inválida.');
    const termo = texto.toLowerCase();
    const exatos = produtos.filter((p) => p.codigo.toLowerCase() === termo || (p.codigoBarras && p.codigoBarras === termo));
    const achados = exatos.length ? exatos : produtos.filter((p) => p.descricao.toLowerCase().includes(termo));
    if (achados.length === 0) return setAviso('Produto não encontrado.');
    if (achados.length === 1) return incluir(achados[0], qtdNum);
    setOpcoes(achados.slice(0, 8));
    setOpcaoSel(0);
    setAviso(`${achados.length} produtos encontrados. Escolha um.`);
  };

  const alterarQuantidade = (idx: number, texto: string) => {
    const q = Number(texto.replace(',', '.'));
    if (!(q > 0)) return setAviso('Quantidade inválida.');
    if (q !== itens[idx]?.quantidade) setItens(itens.map((it, i) => (i === idx ? { ...it, quantidade: q } : it)));
    setAviso('');
  };

  const pedirConfirmacao = (c: Confirmacao) => { setConfirmacao(c); setModal('confirmar'); };

  // Pede confirmação em uma janela de destaque antes de apagar o item.
  const cancelarItem = (idx: number) => {
    const item = itens[idx];
    if (!item) return;
    pedirConfirmacao({
      titulo: 'Cancelar item',
      mensagem: `Deseja cancelar o item ${idx + 1} - ${item.produto.descricao}?`,
      rotulo: 'Cancelar item',
      acao: () => { setItens(itens.filter((_, i) => i !== idx)); setSel(-1); },
    });
  };

  const limparVenda = () => {
    setItens([]); setSel(-1); setOpcoes([]); setBusca(''); setAviso('');
    setCliente(null); setObservacoes('');
  };

  const cancelarVenda = () => {
    if (!emVenda) return limparVenda();
    pedirConfirmacao({
      titulo: 'Cancelar venda',
      mensagem: `Deseja cancelar a venda em andamento? Os ${itens.length} item(ns) lançados serão descartados.`,
      rotulo: 'Cancelar venda',
      acao: limparVenda,
    });
  };

  const aguardar = () => {
    if (!emVenda) return setAviso('Não há venda para colocar em espera.');
    setEspera([...espera, { itens, cliente, observacoes }]);
    setItens([]); setSel(-1); setCliente(null); setObservacoes(''); setAviso('Venda colocada em espera.');
  };

  // shortcut: a NFC-e é só registrada como tipo fiscal, sem transmissão à SEFAZ; ligar ao emissor quando existir. Estoque não é baixado.
  const finalizar = (tipo: TipoFinalizacao, f: Fechamento) => {
    const venda: Venda = { itens, cliente, observacoes, finalizada: { tipo, ...f } };
    setFinalizadas([...finalizadas, venda]);
    setUltima(venda);
    const porForma = new Map<string, number>();
    f.pagamentos.forEach((p) => porForma.set(p.forma, (porForma.get(p.forma) ?? 0) + p.valor));
    if (f.troco) porForma.set('Dinheiro', (porForma.get('Dinheiro') ?? 0) - f.troco); // o troco sai do dinheiro
    const gravada = registrarVenda({
      tipo, data: new Date().toISOString(), cliente: cliente?.nome ?? '', operador, itens: itens.length, total: f.total,
      pagamentos: [...porForma.keys()], observacoes,
      valoresPagamento: [...porForma].map(([forma, valor]) => ({ forma, valor: Math.round(valor * 100) / 100 })),
    });
    setItens([]); setSel(-1); setCliente(null); setObservacoes(''); setModal('imprimir');
    setAviso(
      `${tipo} finalizado: ${formatarMoeda(f.total)}${f.troco ? ` · Troco ${formatarMoeda(f.troco)}` : ''}` +
      (gravada.success ? '' : ` · ATENÇÃO: ${gravada.error}`)
    );
  };

  const retomar = (idx: number) => {
    if (emVenda) return setAviso('Conclua ou ponha em espera a venda atual antes de retomar outra.');
    const v = espera[idx];
    setItens(v.itens); setCliente(v.cliente); setObservacoes(v.observacoes);
    setEspera(espera.filter((_, i) => i !== idx));
    setModal(null);
    setAviso('');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const acoes: Record<string, () => void> = modal
        ? { Escape: () => setModal(null) }
        : {
            F8: () => setModal('clientes'),
            F3: () => emVenda && setModal('pagamento'),
            F5: cancelarVenda,
            F1: aguardar,
            F11: () => setModal('listagem'),
            F12: () => setModal('observacoes'),
            // "*" leva ao campo de quantidade (Enter ali volta para a busca)
            '*': () => qtdRef.current?.focus(),
            // "/" edita a quantidade do item selecionado (ou do último lançado)
            '/': () => {
              const idx = sel >= 0 ? sel : itens.length - 1;
              document.querySelector<HTMLInputElement>(`[data-qtd-item="${idx}"]`)?.focus();
            },
            // Delete só apaga item fora dos campos de edição; na busca, só com ela vazia
            Delete: () => (e.target === document.body || (e.target === buscaRef.current && !busca)) && cancelarItem(sel >= 0 ? sel : itens.length - 1),
            Escape: () => (emVenda ? cancelarVenda() : sair()),
          };
      if (e.key === '/' && busca) return; // com texto na busca, a barra é só um caractere (ex.: 1/2)
      const fn = acoes[e.key];
      if (!fn) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const acoes = [
    { rotulo: 'Espera (F1)', icone: Pause, ao: aguardar },
    { rotulo: `Listagem (F11)${espera.length ? ` · ${espera.length}` : ''}`, icone: ListChecks, ao: () => setModal('listagem') },
    { rotulo: 'Cancelar venda (F5)', icone: XCircle, ao: cancelarVenda },
    { rotulo: 'Cliente (F8)', icone: User, ao: () => setModal('clientes') },
    { rotulo: 'Observações (F12)', icone: FileText, ao: () => setModal('observacoes') },
  ];

  return (
    <div className="pdv">
      {modal === 'clientes' && <ModalClientes aoEscolher={(c) => { setCliente(c); setModal(null); }} aoFechar={() => setModal(null)} />}
      {modal === 'observacoes' && <ModalObservacoes valor={observacoes} aoSalvar={(v) => { setObservacoes(v); setModal(null); }} aoFechar={() => setModal(null)} />}
      {modal === 'listagem' && <ModalListagem atual={{ itens, cliente, observacoes }} espera={espera} finalizadas={finalizadas} aoRetomar={retomar} aoFechar={() => setModal(null)} />}
      {modal === 'ajuste' && ajusteItem && itens[ajusteItem.idx] && (
        <ModalAjusteItem
          tipo={ajusteItem.tipo}
          item={itens[ajusteItem.idx]}
          aoConfirmar={(v) => { setItens(itens.map((it, i) => (i === ajusteItem.idx ? { ...it, ajuste: it.ajuste + v } : it))); setModal(null); }}
          aoFechar={() => setModal(null)}
        />
      )}
      {modal === 'confirmar' && confirmacao && (
        <ModalConfirmar
          titulo={confirmacao.titulo}
          mensagem={confirmacao.mensagem}
          rotulo={confirmacao.rotulo}
          aoConfirmar={() => { confirmacao.acao(); setModal(null); }}
          aoFechar={() => setModal(null)}
        />
      )}
      {modal === 'imprimir' && ultima?.finalizada && (
        <ModalImprimir
          tipo={ultima.finalizada.tipo}
          aoImprimir={() => { imprimirVenda(ultima, operador); setModal(null); }}
          aoFechar={() => setModal(null)}
        />
      )}
      {modal === 'pagamento' && (
        <ModalPagamento
          subtotal={total}
          aoFinalizar={finalizar}
          aoFechar={() => setModal(null)}
        />
      )}

      <nav className="pdv-lateral" aria-label="Ações do caixa">
        <div className="pdv-marca">NEXOS<small>PDV</small></div>
        {acoes.map((a) => (
          <button key={a.rotulo} onClick={a.ao} disabled={!a.ao} title={a.ao ? undefined : 'Em desenvolvimento'}>
            <a.icone size={26} strokeWidth={1.5} />{a.rotulo}
          </button>
        ))}
        <span className="pdv-flex" />
        <button onClick={sair} title={itens.length ? 'Finalize ou cancele a venda para sair' : undefined}><LogOut size={26} strokeWidth={1.5} />Sair (Esc)</button>
      </nav>

      <div className="pdv-area">
        <div className="pdv-topo">
          <div className="pdv-busca">
            <Search size={20} />
            <input
              ref={buscaRef}
              value={busca}
              onChange={(e) => { setBusca(e.target.value); setOpcoes([]); }}
              onKeyDown={(e) => {
                if (opcoes.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                  e.preventDefault();
                  setOpcaoSel((s) => (s + (e.key === 'ArrowDown' ? 1 : opcoes.length - 1)) % opcoes.length);
                } else if (e.key === 'Enter') {
                  if (opcoes.length) incluir(opcoes[opcaoSel] ?? opcoes[0], qtdNum > 0 ? qtdNum : 1);
                  else buscar();
                }
              }}
              placeholder="Digite o código, barras ou descrição do produto (Enter)"
              aria-label="Buscar produto"
            />
            {opcoes.length > 0 && (
              <ul className="pdv-opcoes">
                {opcoes.map((p, n) => (
                  <li key={p.id}>
                    <button className={n === opcaoSel ? 'ativa' : ''} onMouseEnter={() => setOpcaoSel(n)} onClick={() => incluir(p, qtdNum > 0 ? qtdNum : 1)}>
                      <span>{p.codigo} - {p.descricao}</span><b>{formatarMoeda(p.preco)}</b>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="pdv-qtd">Qtd.
            <input
              ref={qtdRef}
              value={quantidade}
              inputMode="decimal"
              onChange={(e) => setQuantidade(e.target.value)}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => e.key === 'Enter' && buscaRef.current?.focus()}
            />
          </label>
          <h1 className="pdv-estado">{emVenda ? 'Venda em andamento' : 'Caixa Livre'}</h1>
        </div>
        {aviso && <p className="pdv-aviso" role="alert">{aviso}</p>}

        <main className="pdv-corpo">
          <section className="pdv-produto">
            <div className="pdv-imagem">
              {atual?.produto.imagem ? <img src={atual.produto.imagem} alt={atual.produto.descricao} /> : <span className="pdv-marca-fundo">NEXOS</span>}
            </div>
            <div className="pdv-nome">{atual ? atual.produto.descricao : 'Aguardando produto'}</div>
            <div className="pdv-valores">
              <label>Quantidade<output>{atual ? `${formatarNumero(atual.quantidade, 3)} ${atual.produto.unidadeVenda}` : '-'}</output></label>
              <label>Vlr. unitário<output>{atual ? formatarMoeda(atual.produto.preco) : '-'}</output></label>
              <label className="pdv-total-item">Total item<output>{atual ? formatarMoeda(atual.quantidade * atual.produto.preco) : '-'}</output></label>
            </div>
          </section>

          <section className="pdv-cupom">
            {(cliente || observacoes) && (
              <div className="pdv-contexto">
                {cliente && <span>Cliente: <b>{cliente.nome}</b></span>}
                {observacoes && <span title={observacoes}>Obs.: {observacoes}</span>}
              </div>
            )}
            <div className="pdv-cupom-cab"><span>Item</span><span>Descrição</span><span>Quant.</span><span>Valor Unit.</span><span>Valor total</span><span /></div>
            <div className="pdv-cupom-itens">
              {itens.map((i, idx) => (
                <div key={idx} className={`pdv-linha${idx === sel ? ' sel' : ''}`} onClick={() => setSel(idx)}>
                  <span>{idx + 1}</span>
                  <span>
                    {i.produto.descricao}
                    <small>
                      {i.produto.codigo}
                      {i.ajuste !== 0 && (
                        <>
                          {` · ${i.ajuste > 0 ? "Acréscimo" : "Desconto"} ${formatarMoeda(Math.abs(i.ajuste))}`}
                          <button
                            className="pdv-x-ajuste"
                            title={`Remover ${i.ajuste > 0 ? "acréscimo" : "desconto"}`}
                            aria-label={`Remover ${i.ajuste > 0 ? "acréscimo" : "desconto"} do item ${idx + 1}`}
                            onClick={(e) => { e.stopPropagation(); setItens(itens.map((it, n) => (n === idx ? { ...it, ajuste: 0 } : it))); }}
                          >×</button>
                        </>
                      )}
                    </small>
                  </span>
                  <span>
                    {/* key força o campo a refletir a quantidade gravada, inclusive quando a edição é recusada */}
                    <input
                      key={i.quantidade}
                      className="pdv-qtd-item"
                      data-qtd-item={idx}
                      defaultValue={String(i.quantidade).replace('.', ',')}
                      inputMode="decimal"
                      aria-label={`Quantidade do item ${idx + 1}`}
                      onClick={(e) => e.stopPropagation()}
                      onFocus={(e) => { setSel(idx); e.target.select(); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); buscaRef.current?.focus(); } }}
                      onBlur={(e) => alterarQuantidade(idx, e.target.value)}
                    />
                  </span>
                  <span>{formatarMoeda(i.produto.preco)}</span>
                  <span>{formatarMoeda(valorItem(i))}</span>
                  <div className="pdv-acoes-item">
                    <button className="acresc" onClick={(e) => { e.stopPropagation(); setAjusteItem({ idx, tipo: 'acrescimo' }); setModal('ajuste'); }} aria-label={`Acréscimo no item ${idx + 1}`} title="Acréscimo">
                      <CircleDollarSign size={15} /><b>+</b>
                    </button>
                    <button className="desc" onClick={(e) => { e.stopPropagation(); setAjusteItem({ idx, tipo: 'desconto' }); setModal('ajuste'); }} aria-label={`Desconto no item ${idx + 1}`} title="Desconto">
                      <CircleDollarSign size={15} /><b>−</b>
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); cancelarItem(idx); }} aria-label={`Cancelar item ${idx + 1}`} title="Cancelar item">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="pdv-resumo">
              <strong>{formatarMoeda(total)}</strong>
            </div>
            <div className="pdv-final">
              <button disabled={!emVenda} onClick={() => setModal('pagamento')}>Finalizar venda (F3)</button>
            </div>
          </section>
        </main>

        <footer className="pdv-status">Operador: {operador} | {agora}</footer>
      </div>
    </div>
  );
};
