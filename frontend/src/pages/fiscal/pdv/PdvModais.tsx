import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, TriangleAlert, X } from 'lucide-react';
import { clientesData } from '../../../data/clientes';
import { formatarMoeda } from '../../../utils/produtoForm';
import type { Cliente, Produto } from '../../../types';

export interface ItemVenda {
  produto: Produto;
  quantidade: number;
  /** Em R$: positivo = acréscimo, negativo = desconto, já sobre o valor do item. */
  ajuste: number;
}

export interface Venda {
  itens: ItemVenda[];
  cliente: Cliente | null;
  observacoes: string;
  finalizada?: { tipo: TipoFinalizacao; total: number; subtotal: number; desconto: number; acrescimo: number; pagamentos: Pagamento[]; troco: number };
}

export type TipoFinalizacao = 'Pedido' | 'NFC-e';

const arredondar = (v: number) => Math.round(v * 100) / 100;
export const lerValor = (texto: string) => arredondar(Number(texto.replace(',', '.')) || 0);
export type ModoAjuste = 'percentual' | 'valor' | 'final';
export interface AjusteEntrada { modo: ModoAjuste; texto: string }
export const ajusteVazio: AjusteEntrada = { modo: 'valor', texto: '' };
type TipoAjuste = 'acrescimo' | 'desconto';

/** Valor do ajuste em R$ sobre a base. Campo vazio = 0. Negativo = entrada inválida. */
export const calcularAjuste = (e: AjusteEntrada, base: number, tipo: TipoAjuste) => {
  if (!e.texto.trim()) return 0;
  const v = lerValor(e.texto);
  if (e.modo === 'percentual') return arredondar((base * v) / 100);
  if (e.modo === 'valor') return v;
  return arredondar(tipo === 'desconto' ? base - v : v - base);
};

export const erroAjuste = (e: AjusteEntrada, base: number, tipo: TipoAjuste) => {
  const aj = calcularAjuste(e, base, tipo);
  if (aj < 0) return e.modo === 'final' ? `O valor final deve ser ${tipo === 'desconto' ? 'menor' : 'maior'} que ${formatarMoeda(base)}.` : 'Informe um valor positivo.';
  if (tipo === 'desconto' && aj > base) return `O desconto não pode passar de ${formatarMoeda(base)}.`;
  return '';
};

export const valorItem =(i: ItemVenda) => arredondar(i.quantidade * i.produto.preco + i.ajuste);
export const totalVenda = (itens: ItemVenda[]) => arredondar(itens.reduce((s, i) => s + valorItem(i), 0));

/** Janela suspensa sobre o PDV, com o fundo escurecido. Clicar fora fecha (o Esc é tratado no Pdv). */
export const Modal: React.FC<{ titulo: string; aoFechar: () => void; largura?: number; perigo?: boolean; children: React.ReactNode }> = ({ titulo, aoFechar, largura = 720, perigo, children }) => (
  <div className="pdv-modal-fundo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
    <div className={`pdv-modal${perigo ? ' perigo' : ''}`} role="dialog" aria-modal="true" aria-label={titulo} style={{ width: largura }}>
      <header>
        <h2>{titulo}</h2>
        <button className="pdv-modal-x" onClick={aoFechar} aria-label="Fechar"><X size={18} /></button>
      </header>
      {children}
    </div>
  </div>
);

/** Confirmação grande e em destaque, para ações que apagam itens ou a venda. */
export const ModalConfirmar: React.FC<{ titulo: string; mensagem: string; rotulo: string; aoConfirmar: () => void; aoFechar: () => void }> = ({ titulo, mensagem, rotulo, aoConfirmar, aoFechar }) => (
  <Modal titulo={titulo} aoFechar={aoFechar} largura={460} perigo>
    <div className="pdv-modal-corpo pdv-confirmar">
      <TriangleAlert size={48} />
      <p>{mensagem}</p>
    </div>
    <footer>
      <button onClick={aoFechar}>Voltar</button>
      <button className="pdv-perigo" autoFocus onClick={aoConfirmar}>{rotulo}</button>
    </footer>
  </Modal>
);

const MODOS: [ModoAjuste, string][] = [['percentual', 'Porcentagem (%)'], ['valor', 'Valor (R$)'], ['final', 'Valor final']];

/** Campo de desconto/acréscimo com três formas de informar: porcentagem, valor ou valor final. */
const CampoAjuste: React.FC<{ rotulo: string; tipo: TipoAjuste; base: number; entrada: AjusteEntrada; aoMudar: (e: AjusteEntrada) => void; autoFocus?: boolean }> = ({ rotulo, tipo, base, entrada, aoMudar, autoFocus }) => {
  const erro = erroAjuste(entrada, base, tipo);
  const aj = calcularAjuste(entrada, base, tipo);
  return (
    <div className="pdv-ajuste">
      <span className="pdv-ajuste-rotulo">{rotulo}</span>
      <div className="pdv-modos" role="group" aria-label={`Forma do ${rotulo.toLowerCase()}`}>
        {MODOS.map(([m, t]) => (
          <button key={m} type="button" className={entrada.modo === m ? 'ativo' : ''} onClick={() => aoMudar({ modo: m, texto: '' })}>{t}</button>
        ))}
      </div>
      <input
        autoFocus={autoFocus}
        inputMode="decimal"
        value={entrada.texto}
        placeholder={entrada.modo === 'percentual' ? '0,00 %' : '0,00'}
        aria-label={rotulo}
        onChange={(e) => aoMudar({ ...entrada, texto: e.target.value })}
      />
      <small className={erro ? 'pdv-erro' : 'pdv-previa'}>
        {entrada.texto.trim() ? erro || `${tipo === 'desconto' ? '− ' : '+ '}${formatarMoeda(aj)}` : ' '}
      </small>
    </div>
  );
};

export const ModalClientes: React.FC<{ aoEscolher: (c: Cliente | null) => void; aoFechar: () => void }> = ({ aoEscolher, aoFechar }) => {
  const [texto, setTexto] = useState('');
  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return clientesData
      .filter((c) => c.status === 'Ativo' && (!t || [c.nome, c.cpfCnpj, c.telefone].some((v) => v.toLowerCase().includes(t))))
      .slice(0, 50); // shortcut: 50 primeiros resultados, refine pela busca
  }, [texto]);

  return (
    <Modal titulo="Clientes" aoFechar={aoFechar}>
      <label className="pdv-modal-busca">
        <Search size={16} />
        <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nome, CPF/CNPJ ou telefone" />
      </label>
      <div className="pdv-modal-corpo">
        <table className="pdv-tabela">
          <thead><tr><th>Cliente</th><th>CPF/CNPJ</th><th>Telefone</th><th>Cidade/UF</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id} onClick={() => aoEscolher(c)}>
                <td>{c.nome}</td><td>{c.cpfCnpj}</td><td>{c.telefone}</td><td>{c.cidade}/{c.uf}</td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={4} className="pdv-vazio">Nenhum cliente encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
      <footer>
        <button onClick={() => aoEscolher(null)}>Sem cliente</button>
        <button onClick={aoFechar}>Fechar</button>
      </footer>
    </Modal>
  );
};

const LIMITE_OBSERVACOES = 500;

export const ModalObservacoes: React.FC<{ valor: string; aoSalvar: (v: string) => void; aoFechar: () => void }> = ({ valor, aoSalvar, aoFechar }) => {
  const [texto, setTexto] = useState(valor);
  return (
    <Modal titulo="Observações do pedido" aoFechar={aoFechar} largura={560}>
      <div className="pdv-modal-corpo">
        <textarea
          autoFocus
          rows={8}
          maxLength={LIMITE_OBSERVACOES}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Digite as observações deste pedido"
        />
        <small className="pdv-contador">{texto.length}/{LIMITE_OBSERVACOES}</small>
      </div>
      <footer>
        <button onClick={() => setTexto('')}>Limpar</button>
        <button onClick={aoFechar}>Cancelar</button>
        <button className="pdv-primario" onClick={() => aoSalvar(texto.trim())}>Salvar</button>
      </footer>
    </Modal>
  );
};

export const ModalAjusteItem: React.FC<{ tipo: 'acrescimo' | 'desconto'; item: ItemVenda; aoConfirmar: (ajuste: number) => void; aoFechar: () => void }> = ({ tipo, item, aoConfirmar, aoFechar }) => {
  const [entrada, setEntrada] = useState(ajusteVazio);
  const base = valorItem(item);
  const aj = calcularAjuste(entrada, base, tipo);
  const invalido = !!erroAjuste(entrada, base, tipo) || aj <= 0;
  const confirmar = () => !invalido && aoConfirmar(tipo === 'desconto' ? -aj : aj);

  return (
    <Modal titulo={`${tipo === 'desconto' ? 'Desconto' : 'Acréscimo'} no item`} aoFechar={aoFechar} largura={440}>
      <div className="pdv-modal-corpo" onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && confirmar()}>
        <p className="pdv-modal-sub">{item.produto.descricao} · valor atual {formatarMoeda(base)}</p>
        <CampoAjuste autoFocus rotulo={tipo === 'desconto' ? 'Desconto' : 'Acréscimo'} tipo={tipo} base={base} entrada={entrada} aoMudar={setEntrada} />
      </div>
      <footer>
        <button onClick={aoFechar}>Cancelar</button>
        <button className="pdv-primario" disabled={invalido} onClick={confirmar}>Aplicar</button>
      </footer>
    </Modal>
  );
};

/** Aceita só dígitos e uma única vírgula (centavos). */
const somenteValor = (t: string) => {
  const limpo = t.replace(/[^0-9,]/g, '');
  const i = limpo.indexOf(',');
  return i < 0 ? limpo : limpo.slice(0, i + 1) + limpo.slice(i + 1).replace(/,/g, '');
};

const FORMAS_PAGAMENTO = ['Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'PIX', 'Outros'];

export interface Pagamento { forma: string; valor: number }
export interface Fechamento { pagamentos: Pagamento[]; subtotal: number; desconto: number; acrescimo: number; total: number; troco: number }

export const ModalImprimir: React.FC<{ tipo: TipoFinalizacao; aoImprimir: () => void; aoFechar: () => void }> = ({ tipo, aoImprimir, aoFechar }) => (
  <Modal titulo={`${tipo === 'NFC-e' ? 'NFC-e' : 'Pedido'} finalizado`} aoFechar={aoFechar} largura={380}>
    <div className="pdv-modal-corpo">
      <p className="pdv-pergunta">Deseja imprimir {tipo === 'NFC-e' ? 'a NFC-e' : 'o pedido'}?</p>
    </div>
    <footer>
      <button onClick={aoFechar}>Não</button>
      <button className="pdv-primario" autoFocus onClick={aoImprimir}>Sim, imprimir</button>
    </footer>
  </Modal>
);

/** No PDV escolhe-se o documento (`aoFinalizar`); na NF-e há só uma confirmação (`aoConfirmar`), sem desconto/acréscimo (a nota já os tem). */
type PropsPagamento = { subtotal: number; aoFechar: () => void; titulo?: string; semAjustes?: boolean }
  & ({ aoFinalizar: (tipo: TipoFinalizacao, f: Fechamento) => void; aoConfirmar?: undefined } | { aoConfirmar: (f: Fechamento) => void; aoFinalizar?: undefined });

export const ModalPagamento: React.FC<PropsPagamento> = (props) => {
  const { subtotal, aoFechar, titulo = 'Finalizar venda', semAjustes } = props;
  const [descE, setDescE] = useState(ajusteVazio);
  const [acrE, setAcrE] = useState(ajusteVazio);
  const [tipoAjuste, setTipoAjuste] = useState<'desconto' | 'acrescimo' | null>(null); // aba aberta
  const [rascunho, setRascunho] = useState(ajusteVazio);
  const [avisoPagto, setAvisoPagto] = useState('');
  const [formaSel, setFormaSel] = useState(-1); // forma acesa pelo teclado
  const valorRef = useRef<HTMLInputElement>(null);
  const formasRef = useRef<HTMLDivElement>(null);
  const [valor, setValor] = useState('');
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);

  // O desconto incide sobre o subtotal e o acréscimo sobre o valor já com desconto.
  const erroAjustes = erroAjuste(descE, subtotal, 'desconto') || erroAjuste(acrE, subtotal - calcularAjuste(descE, subtotal, 'desconto'), 'acrescimo');
  const desconto = erroAjuste(descE, subtotal, 'desconto') ? 0 : calcularAjuste(descE, subtotal, 'desconto');
  const acrescimo = erroAjustes ? 0 : calcularAjuste(acrE, arredondar(subtotal - desconto), 'acrescimo');
  const total = arredondar(subtotal - desconto + acrescimo);
  const pago = arredondar(pagamentos.reduce((s, p) => s + p.valor, 0));
  const restante = Math.max(0, arredondar(total - pago));
  const excesso = Math.max(0, arredondar(pago - total));
  const emDinheiro = pagamentos.filter((p) => p.forma === 'Dinheiro').reduce((s, p) => s + p.valor, 0);
  const erro = excesso > emDinheiro ? 'Só o pagamento em dinheiro pode gerar troco.' : '';
  const podeFinalizar = total > 0 && restante === 0 && !erro && !erroAjustes;

  // Não encerra com valor restante. Vale para os botões e para os atalhos F4 (pedido) e F3 (NFC-e).
  const finalizarComo = (tipo: TipoFinalizacao) => {
    if (!podeFinalizar) {
      setAvisoPagto(restante > 0 ? `Ainda há valor restante: ${formatarMoeda(restante)}.` : "Informe o pagamento para finalizar.");
      return;
    }
    const fechamento = { pagamentos, subtotal, desconto, acrescimo, total, troco: excesso };
    if (props.aoConfirmar) props.aoConfirmar(fechamento);
    else props.aoFinalizar(tipo, fechamento);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const acao: Record<string, () => void> = {
        ...(semAjustes ? {} : { "-": () => escolherAjuste("desconto"), "+": () => escolherAjuste("acrescimo") }),
        ...(props.aoConfirmar ? {} : { F4: () => finalizarComo("Pedido") }),
        F3: () => finalizarComo("NFC-e"),
      };
      const fn = acao[e.key];
      if (!fn) return;
      e.preventDefault();
      if (!e.repeat) fn();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // A aba abre com campo limpo; só vale depois de "Lançar", quando passa para a listagem.
  const escolherAjuste = (t: 'desconto' | 'acrescimo') => {
    setTipoAjuste(tipoAjuste === t ? null : t);
    setRascunho(ajusteVazio);
  };
  const baseRascunho = tipoAjuste === 'desconto' ? subtotal : arredondar(subtotal - desconto);
  const rascunhoValido = !!tipoAjuste && !erroAjuste(rascunho, baseRascunho, tipoAjuste) && calcularAjuste(rascunho, baseRascunho, tipoAjuste) > 0;
  const lancar = () => {
    if (!rascunhoValido) return;
    (tipoAjuste === 'desconto' ? setDescE : setAcrE)(rascunho);
    setTipoAjuste(null);
    setRascunho(ajusteVazio);
    valorRef.current?.focus();
  };

  // Enter no valor leva às formas de pagamento; setas sobem e descem entre elas (Enter escolhe).
  const botoesForma = () => Array.from(formasRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
  const moverForma = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const bs = botoesForma();
    const i = bs.indexOf(document.activeElement as HTMLButtonElement);
    const prox = (i + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length;
    bs[prox]?.focus();
    setFormaSel(prox);
  };

  const adicionar = (forma: string) => {
    const v = valor ? lerValor(valor) : restante;
    if (!(v > 0)) return;
    // Só dinheiro pode passar do que falta pagar (gera troco).
    if (forma !== 'Dinheiro' && v > restante) {
      setAvisoPagto(`${forma} não pode passar do restante (${formatarMoeda(restante)}). Só dinheiro gera troco.`);
      return;
    }
    setAvisoPagto('');
    setPagamentos([...pagamentos, { forma, valor: v }]); setValor(''); valorRef.current?.focus();
  };

  return (
    <Modal titulo={titulo} aoFechar={aoFechar} largura={820}>
      <div className="pdv-modal-corpo pdv-pagamento">
        <div className="pdv-lado-formas">
          <label className="pdv-campo">Valor do pagamento (R$)
            <input ref={valorRef} autoFocus inputMode="decimal" value={valor} placeholder={restante ? restante.toFixed(2).replace(".", ",") : "0,00"} onChange={(e) => { setValor(somenteValor(e.target.value)); setAvisoPagto(''); }} onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              // preventDefault: sem ele o mesmo Enter "clica" no botão que acabou de receber o foco e já lança em dinheiro.
              e.preventDefault();
              if (botoesForma().length) { botoesForma()[0].focus(); setFormaSel(0); }
            }} />
          </label>
          <span className="pdv-ajuste-rotulo">Formas de pagamento</span>
          <div className="pdv-formas-lista" ref={formasRef} onKeyDown={moverForma} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFormaSel(-1); }}>
            {FORMAS_PAGAMENTO.map((f, n) => <button key={f} className={n === formaSel ? "sel" : ""} onMouseEnter={() => setFormaSel(-1)} disabled={total <= 0 || (restante === 0 && !valor)} onClick={() => adicionar(f)}>{f}</button>)}
          </div>
        </div>
        <div className="pdv-lado-valores">
          <div className="pdv-totais">
            <span>Subtotal<b>{formatarMoeda(subtotal)}</b></span>
            {desconto > 0 && <span>Desconto<b>− {formatarMoeda(desconto)}</b></span>}
            {acrescimo > 0 && <span>Acréscimo<b>+ {formatarMoeda(acrescimo)}</b></span>}
            <span>Restante<b>{formatarMoeda(restante)}</b></span>
            <strong>{formatarMoeda(total)}</strong>
          </div>
          {!semAjustes && <div className="pdv-botoes-ajuste">
            <button type="button" className={tipoAjuste === "desconto" ? "ativo" : ""} aria-pressed={tipoAjuste === "desconto"} onClick={() => escolherAjuste("desconto")}>Desconto (−)</button>
            <button type="button" className={tipoAjuste === "acrescimo" ? "ativo" : ""} aria-pressed={tipoAjuste === "acrescimo"} onClick={() => escolherAjuste("acrescimo")}>Acréscimo (+)</button>
          </div>}
          {!semAjustes && tipoAjuste && (
            <div className="pdv-aba-ajuste">
              <CampoAjuste autoFocus rotulo={tipoAjuste === "desconto" ? "Desconto" : "Acréscimo"} tipo={tipoAjuste} base={baseRascunho} entrada={rascunho} aoMudar={setRascunho} />
              <button type="button" className="pdv-primario" disabled={!rascunhoValido} onClick={lancar}>
                {tipoAjuste === "desconto" ? "Lançar desconto" : "Lançar acréscimo"}
              </button>
            </div>
          )}
          <table className="pdv-tabela">
            <tbody>
              {desconto > 0 && <tr><td>Desconto</td><td>− {formatarMoeda(desconto)}</td><td><button onClick={() => setDescE(ajusteVazio)} aria-label="Remover desconto">Remover</button></td></tr>}
              {acrescimo > 0 && <tr><td>Acréscimo</td><td>+ {formatarMoeda(acrescimo)}</td><td><button onClick={() => setAcrE(ajusteVazio)} aria-label="Remover acréscimo">Remover</button></td></tr>}
              {pagamentos.map((p, i) => (
                <tr key={i}>
                  <td>{p.forma}</td><td>{formatarMoeda(p.valor)}</td>
                  <td><button onClick={() => setPagamentos(pagamentos.filter((_, j) => j !== i))} aria-label={`Remover ${p.forma}`}>Remover</button></td>
                </tr>
              ))}
              {pagamentos.length === 0 && !desconto && !acrescimo && <tr><td className="pdv-vazio">Escolha uma forma de pagamento.</td></tr>}
            </tbody>
          </table>
          {excesso > 0 && !erro && <p className="pdv-troco">Troco: <b>{formatarMoeda(excesso)}</b></p>}
          {(erro || erroAjustes || avisoPagto) && <small className="pdv-erro">{erro || erroAjustes || avisoPagto}</small>}
        </div>
      </div>
      <footer>
        <button onClick={aoFechar}>Voltar</button>
        {/* O tipo do documento é escolhido por último, com o pagamento já informado. */}
        {props.aoConfirmar && (
          <button className="pdv-primario" disabled={!podeFinalizar} title={podeFinalizar ? undefined : restante > 0 ? `Ainda há valor restante: ${formatarMoeda(restante)}` : 'Informe o pagamento completo'}
            onClick={() => finalizarComo('NFC-e')}>Confirmar pagamento (F3)</button>
        )}
        {!props.aoConfirmar && (['Pedido', 'NFC-e'] as const).map((tipo) => (
          <button key={tipo} className="pdv-primario" disabled={!podeFinalizar} title={podeFinalizar ? undefined : restante > 0 ? `Ainda há valor restante: ${formatarMoeda(restante)}` : 'Informe o pagamento completo'}
            onClick={() => finalizarComo(tipo)}>
            {tipo === 'NFC-e' ? 'Finalizar com NFC-e (F3)' : 'Finalizar como pedido (F4)'}
          </button>
        ))}
      </footer>
    </Modal>
  );
};

/** Vendas da sessão do caixa: finalizadas, em espera e a atual. Ficam só em memória: somem ao fechar o PDV. */
export const ModalListagem: React.FC<{ atual: Venda; espera: Venda[]; finalizadas: Venda[]; aoRetomar: (idx: number) => void; aoFechar: () => void }> = ({ atual, espera, finalizadas, aoRetomar, aoFechar }) => {
  const linhas = [
    ...finalizadas.map((venda) => ({ venda, situacao: `Finalizada · ${venda.finalizada?.tipo}`, idx: -1 })),
    ...espera.map((venda, idx) => ({ venda, situacao: 'Em espera', idx })),
    ...(atual.itens.length ? [{ venda: atual, situacao: 'Em andamento', idx: -1 }] : []),
  ];

  return (
    <Modal titulo="Listagem de vendas" aoFechar={aoFechar} largura={800}>
      <div className="pdv-modal-corpo">
        <table className="pdv-tabela">
          <thead><tr><th>Nº</th><th>Situação</th><th>Cliente</th><th>Itens</th><th>Total</th><th /></tr></thead>
          <tbody>
            {linhas.map((l, n) => (
              <tr key={n}>
                <td>{n + 1}</td>
                <td>{l.situacao}</td>
                <td>{l.venda.cliente?.nome ?? '-'}</td>
                <td>{l.venda.itens.length}</td>
                <td>{formatarMoeda(l.venda.finalizada?.total ?? totalVenda(l.venda.itens))}</td>
                <td>{l.idx >= 0 && <button className="pdv-primario" onClick={() => aoRetomar(l.idx)}>Retomar</button>}</td>
              </tr>
            ))}
            {linhas.length === 0 && <tr><td colSpan={6} className="pdv-vazio">Nenhuma venda nesta sessão.</td></tr>}
          </tbody>
        </table>
      </div>
      <footer><button onClick={aoFechar}>Fechar</button></footer>
    </Modal>
  );
};
