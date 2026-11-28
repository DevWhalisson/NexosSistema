import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, FileCheck, Plus, Search, Trash2 } from 'lucide-react';
import { clientesData } from '../../../data/clientes';
import { listarProdutos } from '../../../services/produtoStorage';
import { listarUsuarios } from '../../../services/usuarioStorage';
import {
  agoraHora, cfopNfe, DESTINOS_NFE, FINALIDADES_NFE, FRETES_POR_CONTA, hojeISO, NATUREZAS_NFE, obterNfe, PRESENCAS_NFE,
  proximoNumeroNfe, salvarNfe, TIPOS_DOC_REFERENCIADO, TIPOS_OPERACAO_NFE, totalItemNfe, totalNfe, totalProdutosNfe, TRANSPORTE_VAZIO,
  type ItemNfe, type Nfe, type PagamentoNfe, type TipoOperacaoNfe, type TransporteNfe,
} from '../../../services/nfeStorage';
import { Modal, ModalPagamento } from '../pdv/PdvModais';
import { abrirPreviaNfe } from './nfePrevia';
import { obterUsuarioAtual } from '../../../utils/produtoPermissoes';
import { formatarMoeda } from '../../../utils/produtoForm';
import type { Cliente, Produto } from '../../../types';
import '../orcamentos/Orcamentos.css';
import '../pdv/Pdv.css'; // estilos do modal de pagamento reaproveitado do PDV
import './Nfe.css';

const LIMITE_TEXTO = 4000;
const SERIE = 1;
type SecaoId = 'nota' | 'cliente' | 'referenciada' | 'produtos' | 'totais' | 'transporte' | 'outros';

const Secao: React.FC<{
  id: SecaoId; aberta: SecaoId[]; alternar: (id: SecaoId) => void; titulo: string; opcional?: boolean; resumo?: string; children: React.ReactNode;
}> = ({ id, aberta, alternar, titulo, opcional, resumo, children }) => {
  const ativa = aberta.includes(id);
  return (
    <section className={`nfe-secao${ativa ? ' aberta' : ''}`}>
      <button type="button" className="nfe-secao-topo" onClick={() => alternar(id)} aria-expanded={ativa}>
        <span className="nfe-secao-titulo">{titulo}{opcional && <em className="nfe-opcional"> (opcional)</em>}</span>
        {resumo && <span className="nfe-secao-resumo">{resumo}</span>}
        <ChevronDown size={18} className="nfe-secao-seta" />
      </button>
      {ativa && <div className="nfe-secao-corpo">{children}</div>}
    </section>
  );
};

const enderecoDe = (c: Cliente) => {
  const rua = [c.logradouro, c.numero].filter(Boolean).join(', ');
  return [rua, c.complemento, c.bairro, [c.cidade, c.uf].filter(Boolean).join('/'), c.cep].filter(Boolean).join(', ');
};

export const NfeForm: React.FC = () => {
  const navigate = useNavigate();
  const { nfeId } = useParams<{ nfeId: string }>();
  const existente = useMemo(() => (nfeId && nfeId !== 'nova' ? obterNfe(nfeId) : undefined), [nfeId]);
  const naoEncontrada = !!nfeId && nfeId !== 'nova' && !existente;
  const numero = useMemo(() => existente?.numero ?? proximoNumeroNfe(), [existente]);
  const operador = existente?.operador ?? obterUsuarioAtual()?.nome ?? 'Sistema';

  const [aberta, setAberta] = useState<SecaoId[]>(['nota', 'cliente', 'produtos']);
  const [tipoOperacao, setTipoOperacao] = useState<TipoOperacaoNfe>(existente?.tipoOperacao ?? 'Saída');
  const [naturezaOperacao, setNaturezaOperacao] = useState(existente?.naturezaOperacao ?? NATUREZAS_NFE[0].natureza);
  const [finalidade, setFinalidade] = useState(existente?.finalidade ?? FINALIDADES_NFE[0]);
  const [presenca, setPresenca] = useState(existente?.indicadorPresenca ?? PRESENCAS_NFE[0]);
  const [consumidorFinal, setConsumidorFinal] = useState(existente?.consumidorFinal ?? true);
  const [destino, setDestino] = useState(existente?.destino ?? DESTINOS_NFE[0]);
  const [dataEmissao, setDataEmissao] = useState(existente?.dataEmissao ?? hojeISO());
  const [dataSaida, setDataSaida] = useState(existente?.dataSaida ?? hojeISO());
  const [horaSaida, setHoraSaida] = useState(existente?.horaSaida ?? agoraHora());
  const [clienteId, setClienteId] = useState(existente?.clienteId ? String(existente.clienteId) : '');
  const [documentos, setDocumentos] = useState(existente?.documentosVinculados ?? []);
  const [tipoDoc, setTipoDoc] = useState<string>(TIPOS_DOC_REFERENCIADO[0]);
  const [chave, setChave] = useState('');
  const [vendedor, setVendedor] = useState(existente?.vendedor ?? obterUsuarioAtual()?.nome ?? '');
  const [itens, setItens] = useState<ItemNfe[]>(existente?.itens ?? []);
  const [busca, setBusca] = useState('');
  const [qtdAdd, setQtdAdd] = useState('');
  const [precoAdd, setPrecoAdd] = useState('');
  const [opcoes, setOpcoes] = useState<Produto[]>([]);
  const [frete, setFrete] = useState(existente?.frete ?? 0);
  const [seguro, setSeguro] = useState(existente?.seguro ?? 0);
  const [despesas, setDespesas] = useState(existente?.despesas ?? 0);
  const [descontoGeral, setDescontoGeral] = useState(existente?.descontoGeral ?? 0);
  const [transporte, setTransporte] = useState<TransporteNfe>(existente?.transporte ?? TRANSPORTE_VAZIO);
  const [observacoes, setObservacoes] = useState(existente?.observacoes ?? '');
  const [infoFisco, setInfoFisco] = useState(existente?.infoFisco ?? '');
  const [modal, setModal] = useState<'pagamento' | 'transmissao' | null>(null);
  const [nfeSalva, setNfeSalva] = useState<Nfe | null>(null);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');

  const naturezas = NATUREZAS_NFE.filter((n) => n.tipo === tipoOperacao);
  const cfop = cfopNfe(tipoOperacao, destino, naturezaOperacao) || existente?.cfop || '';
  const clientes = useMemo(() => clientesData.filter((c) => c.status === 'Ativo' || String(c.id) === clienteId), [clienteId]);
  const cliente = clientesData.find((c) => String(c.id) === clienteId);
  const produtos = useMemo(() => listarProdutos().filter((p) => p.ativo), []);
  const vendedores = useMemo(() => {
    const nomes = listarUsuarios().filter((u) => u.status === 'Ativo').map((u) => u.nome);
    return vendedor && !nomes.includes(vendedor) ? [vendedor, ...nomes] : nomes;
  }, [vendedor]);
  const totalProdutos = totalProdutosNfe({ itens });
  const total = totalNfe({ itens, frete, seguro, despesas, descontoGeral });
  const completa = !!cliente && itens.length > 0;
  const motivoBloqueio = !cliente ? 'Selecione o cliente.' : 'Adicione ao menos um produto.';
  const alternar = (id: SecaoId) => setAberta(aberta.includes(id) ? aberta.filter((s) => s !== id) : [...aberta, id]);

  const mudarTipo = (t: TipoOperacaoNfe) => {
    setTipoOperacao(t);
    setNaturezaOperacao(NATUREZAS_NFE.find((n) => n.tipo === t)?.natureza ?? '');
  };

  const incluir = (p: Produto) => {
    const quantidade = Number(qtdAdd.replace(',', '.')) || 1;
    const preco = precoAdd.trim() ? Number(precoAdd.replace(',', '.')) : p.preco;
    if (!(quantidade > 0) || !(preco >= 0)) return setAviso('Informe quantidade maior que zero e preço válido.');
    const i = itens.findIndex((it) => it.produtoId === p.id && it.preco === preco);
    setItens(i >= 0
      ? itens.map((it, n) => (n === i ? { ...it, quantidade: it.quantidade + quantidade } : it))
      : [...itens, { produtoId: p.id, codigo: p.codigo, descricao: p.descricao, unidade: p.unidadeVenda, quantidade, preco, desconto: 0 }]);
    setOpcoes([]); setBusca(''); setQtdAdd(''); setPrecoAdd(''); setAviso('');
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

  const addDocumento = () => {
    const c = chave.replace(/\D/g, '');
    if (c.length !== 44) return setAviso('A chave de acesso deve ter 44 dígitos.');
    if (documentos.some((d) => d.chave === c)) return setAviso('Esta chave já foi adicionada.');
    setDocumentos([...documentos, { tipo: tipoDoc, chave: c }]); setChave(''); setAviso('');
  };

  const erroDe = (secao: SecaoId, msg: string) => { setAberta((a) => (a.includes(secao) ? a : [...a, secao])); setErro(msg); return null; };

  /** Confere o preenchimento; devolve o destinatário ou `null` (abrindo a seção com o erro). */
  const validar = () => {
    setErro('');
    if (existente?.situacao === 'Cancelada') { setErro('Uma NF-e cancelada não pode ser alterada.'); return null; }
    if (!naturezaOperacao || !cfop) return erroDe('nota', 'Selecione a natureza da operação.');
    if (!dataEmissao || !dataSaida) return erroDe('nota', 'Informe as datas de emissão e de saída.');
    if (dataSaida < dataEmissao) return erroDe('nota', 'A data de saída não pode ser anterior à emissão.');
    if (!cliente) return erroDe('cliente', 'Selecione o cliente.');
    if (itens.length === 0) return erroDe('produtos', 'Adicione ao menos um produto.');
    if (itens.some((i) => !(i.quantidade > 0))) return erroDe('produtos', 'A quantidade de cada item deve ser maior que zero.');
    if (itens.some((i) => i.desconto < 0 || i.desconto > i.quantidade * i.preco)) return erroDe('produtos', 'O desconto de um item não pode ser negativo nem passar do valor do item.');
    if ([frete, seguro, despesas, descontoGeral].some((v) => v < 0)) return erroDe('totais', 'Frete, seguro, outros e descontos não podem ser negativos.');
    if (!(total > 0)) return erroDe('totais', 'O total da NF-e deve ser maior que zero.');
    return cliente;
  };

  /** Grava a nota como Finalizada (`pagamentos` nulo = sem faturamento) e abre a escolha prévia/transmissão. */
  const concluir = (pagamentos: PagamentoNfe[] | null) => {
    const dest = validar();
    if (!dest) return;
    const r = salvarNfe({
      id: existente?.id ?? nfeSalva?.id, serie: existente?.serie ?? SERIE, tipoOperacao, naturezaOperacao, cfop, finalidade, destino, consumidorFinal,
      vendedor, dataEmissao, dataSaida, horaSaida, clienteId: dest.id, destinatario: dest.nome, itens, frete, seguro, despesas, descontoGeral,
      transporte, pagamentos: pagamentos ?? [], documentosVinculados: documentos, indicadorPresenca: presenca, observacoes: observacoes.trim(),
      infoFisco: infoFisco.trim(), operador, situacao: 'Finalizada',
    });
    if (!r.success || !r.nfe) { setModal(null); return setErro(r.error ?? 'Falha ao salvar.'); }
    setNfeSalva(r.nfe);
    setAviso('');
    setModal('transmissao');
  };

  /** Nota já gravada vira Cancelada; nota nova só é descartada. Nos dois casos volta à listagem. */
  const cancelar = () => {
    if (!window.confirm('Cancelar esta NF-e?')) return;
    const gravada = existente ?? nfeSalva;
    if (gravada && gravada.situacao !== 'Cancelada') {
      const r = salvarNfe({ ...gravada, situacao: 'Cancelada' });
      if (!r.success) return setErro(r.error ?? 'Falha ao cancelar.');
    }
    navigate('/fiscal/nfe');
  };

  if (naoEncontrada) {
    return (
      <div className="orc-page">
        <p className="orc-msg erro" role="alert">NF-e não encontrada.</p>
        <button className="orc-btn orc-btn-sec" onClick={() => navigate('/fiscal/nfe')}>Voltar</button>
      </div>
    );
  }

  const num = (set: (v: number) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(Number(e.target.value) || 0);
  const txt = (campo: keyof TransporteNfe) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setTransporte({ ...transporte, [campo]: e.target.value });
  const moeda = (rotulo: string, valor: number, set: (v: number) => void) => (
    <label className="orc-campo">{rotulo}
      <input type="number" min="0" step="any" value={valor} onChange={num(set)} />
    </label>
  );

  return (
    <div className="orc-page">
      <div className="orc-header">
        <button className="orc-back" onClick={() => navigate('/fiscal/nfe')} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="orc-header-icon"><FileCheck size={24} /></div>
        <div className="orc-header-text">
          <h1 className="orc-title">{existente ? `NF-e nº ${existente.numero}` : 'Nova NF-e'}</h1>
          <p className="orc-subtitle">Preencha as seções abaixo para cadastrar a nota</p>
        </div>
      </div>

      <div className="nfe-cabecalho">
        <strong>NF-e: {existente ? numero : 'Novo'} · Série: {existente?.serie ?? SERIE}</strong>
        <strong>Data: {dataEmissao.split('-').reverse().join('/')}</strong>
      </div>

      <Secao id="nota" aberta={aberta} alternar={alternar} titulo="Nota" resumo={`${tipoOperacao} · ${naturezaOperacao}`}>
        <div className="nfe-grade">
          <label className="orc-campo">Número da nota<input value={existente ? numero : 'Automático'} readOnly /></label>
          <label className="orc-campo">Série<input value={existente?.serie ?? SERIE} readOnly /></label>
          <label className="orc-campo">Tipo de operação
            <select value={tipoOperacao} onChange={(e) => mudarTipo(e.target.value as TipoOperacaoNfe)}>
              {TIPOS_OPERACAO_NFE.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="orc-campo">CFOP<input value={cfop} readOnly /></label>
          <label className="orc-campo nfe-l2">Natureza da operação
            <select value={naturezaOperacao} onChange={(e) => setNaturezaOperacao(e.target.value)}>
              {!naturezas.some((n) => n.natureza === naturezaOperacao) && <option>{naturezaOperacao}</option>}
              {naturezas.map((n) => <option key={n.natureza}>{n.natureza}</option>)}
            </select>
          </label>
          <label className="orc-campo">Finalidade da operação
            <select value={finalidade} onChange={(e) => setFinalidade(e.target.value)}>
              {FINALIDADES_NFE.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <label className="orc-campo">Consumidor final
            <select value={consumidorFinal ? 'Sim' : 'Não'} onChange={(e) => setConsumidorFinal(e.target.value === 'Sim')}>
              <option>Sim</option><option>Não</option>
            </select>
          </label>
          <label className="orc-campo nfe-l2">Tipo de atendimento
            <select value={presenca} onChange={(e) => setPresenca(e.target.value)}>
              {PRESENCAS_NFE.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="orc-campo nfe-l2">Destino da operação
            <select value={destino} onChange={(e) => setDestino(e.target.value)}>
              {DESTINOS_NFE.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
          <label className="orc-campo">Data de emissão<input type="date" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} /></label>
          <label className="orc-campo">Data de saída<input type="date" value={dataSaida} min={dataEmissao} onChange={(e) => setDataSaida(e.target.value)} /></label>
          <label className="orc-campo">Hora de saída<input type="time" value={horaSaida} onChange={(e) => setHoraSaida(e.target.value)} /></label>
        </div>
      </Secao>

      <Secao id="cliente" aberta={aberta} alternar={alternar} titulo="Cliente" resumo={cliente?.nome}>
        <div className="nfe-grade">
          <label className="orc-campo nfe-l2">Nome/Razão social
            <select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
              <option value="">Selecione o cliente</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label className="orc-campo">CPF/CNPJ<input value={cliente?.cpfCnpj ?? ''} readOnly /></label>
          <label className="orc-campo">RG ou IE<input value={cliente?.ie ?? cliente?.rg ?? ''} readOnly /></label>
          <label className="orc-campo nfe-l4">Endereço selecionado
            <input value={cliente ? enderecoDe(cliente) || 'Cliente sem endereço cadastrado' : ''} readOnly />
          </label>
        </div>
      </Secao>

      <Secao id="referenciada" aberta={aberta} alternar={alternar} titulo="Nota referenciada" opcional resumo={documentos.length ? `${documentos.length}` : undefined}>
        <div className="orc-add">
          <label className="orc-campo">Tipo de documento
            <select value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value)}>
              {TIPOS_DOC_REFERENCIADO.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="orc-campo nfe-chave">Chave de acesso
            <input value={chave} inputMode="numeric" maxLength={54} onChange={(e) => setChave(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDocumento(); } }} />
          </label>
          <button className="orc-btn nfe-btn-baixo" onClick={addDocumento}><Plus size={16} /> Adicionar</button>
        </div>
        {aberta.includes('referenciada') && aviso && <p className="orc-msg">{aviso}</p>}
        <ul className="nfe-docs">
          {documentos.map((d) => (
            <li key={d.chave}><span>{d.tipo} · {d.chave}</span><button className="orc-del" onClick={() => setDocumentos(documentos.filter((x) => x.chave !== d.chave))} aria-label={`Remover chave ${d.chave}`}><Trash2 size={16} /></button></li>
          ))}
        </ul>
      </Secao>

      <Secao id="produtos" aberta={aberta} alternar={alternar} titulo="Produtos" resumo={formatarMoeda(totalProdutos)}>
        <div className="nfe-grade">
          <label className="orc-campo nfe-l2">Vendedor
            <select value={vendedor} onChange={(e) => setVendedor(e.target.value)}>
              <option value="">Sem vendedor</option>
              {vendedores.map((v) => <option key={v}>{v}</option>)}
            </select>
          </label>
        </div>
        <div className="orc-scroll">
          <table className="orc-table">
            <thead>
              <tr><th>#</th><th>Produto</th><th>Un.</th><th className="d">Qtd.</th><th className="d">Valor unit.</th><th className="d">Desconto (R$)</th><th className="d">Total</th><th aria-label="Ações" /></tr>
            </thead>
            <tbody>
              {itens.map((i, idx) => (
                <tr key={`${i.produtoId}-${i.preco}`}>
                  <td>{idx + 1}</td>
                  <td>{i.codigo} - {i.descricao}</td>
                  <td>{i.unidade}</td>
                  <td className="d"><input type="number" min="0" step="any" value={i.quantidade} onChange={(e) => alterar(idx, 'quantidade', e.target.value)} aria-label={`Quantidade de ${i.descricao}`} /></td>
                  <td className="d">{formatarMoeda(i.preco)}</td>
                  <td className="d"><input type="number" min="0" step="any" value={i.desconto} onChange={(e) => alterar(idx, 'desconto', e.target.value)} aria-label={`Desconto de ${i.descricao}`} /></td>
                  <td className="d">{formatarMoeda(totalItemNfe(i))}</td>
                  <td className="orc-acoes"><button className="orc-del" onClick={() => setItens(itens.filter((_, n) => n !== idx))} aria-label={`Remover ${i.descricao}`}><Trash2 size={16} /></button></td>
                </tr>
              ))}
              {itens.length === 0 && <tr><td colSpan={8} className="orc-vazio">Não há nenhum produto lançado.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="orc-add nfe-add">
          <label className="orc-campo nfe-produto">Produto
            <span className="orc-busca">
              <Search size={16} />
              <input
                value={busca}
                onChange={(e) => { setBusca(e.target.value); setOpcoes([]); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } }}
                placeholder="Pesquise por código, cód. barras ou descrição (Enter)"
                aria-label="Buscar produto"
              />
            </span>
          </label>
          <label className="orc-campo nfe-pequeno">Quantidade
            <input inputMode="decimal" value={qtdAdd} placeholder="1" onChange={(e) => setQtdAdd(e.target.value)} />
          </label>
          <label className="orc-campo nfe-pequeno">Preço unitário
            <input inputMode="decimal" value={precoAdd} placeholder="do cadastro" onChange={(e) => setPrecoAdd(e.target.value)} />
          </label>
          <button className="orc-btn nfe-btn-baixo" onClick={buscar}><Plus size={16} /> Adicionar</button>
          {opcoes.length > 0 && (
            <ul className="orc-opcoes">
              {opcoes.map((p) => (
                <li key={p.id}><button onClick={() => incluir(p)}><span>{p.codigo} - {p.descricao}</span><b>{formatarMoeda(p.preco)}</b></button></li>
              ))}
            </ul>
          )}
        </div>
        {aberta.includes('produtos') && aviso && <p className="orc-msg">{aviso}</p>}
      </Secao>

      <Secao id="totais" aberta={aberta} alternar={alternar} titulo="Totais da nota" resumo={formatarMoeda(total)}>
        <div className="nfe-grade">
          <label className="orc-campo">Total produtos<input value={formatarMoeda(totalProdutos)} readOnly /></label>
          {moeda('Descontos R$', descontoGeral, setDescontoGeral)}
          {moeda('Seguro R$', seguro, setSeguro)}
          {moeda('Outros R$', despesas, setDespesas)}
          {moeda('Frete R$', frete, setFrete)}
          <p className="nfe-total-nota">Total nota<strong>{formatarMoeda(total)}</strong></p>
        </div>
        <p className="orc-msg">O cálculo de ICMS, ST, IPI e demais tributos ainda não está disponível.</p>
      </Secao>

      <Secao id="transporte" aberta={aberta} alternar={alternar} titulo="Transportadora" opcional resumo={transporte.nome || undefined}>
        <div className="nfe-grade">
          <label className="orc-campo nfe-l2">Frete
            <select value={transporte.freteConta} onChange={txt('freteConta')}>
              {FRETES_POR_CONTA.map((f) => <option key={f.codigo} value={f.codigo}>{f.descricao}</option>)}
            </select>
          </label>
          <label className="orc-campo nfe-l2">Razão social<input value={transporte.nome} maxLength={60} onChange={txt('nome')} /></label>
          <label className="orc-campo">CPF/CNPJ<input value={transporte.cpfCnpj} maxLength={18} onChange={txt('cpfCnpj')} /></label>
        </div>
        <h3 className="nfe-subtitulo">Volumes</h3>
        <div className="nfe-grade">
          <label className="orc-campo">Quantidade<input value={transporte.volumes} inputMode="numeric" onChange={txt('volumes')} /></label>
          <label className="orc-campo">Espécie<input value={transporte.especie} maxLength={60} onChange={txt('especie')} /></label>
          <label className="orc-campo">Marca<input value={transporte.marca} maxLength={60} onChange={txt('marca')} /></label>
          <label className="orc-campo">Numeração<input value={transporte.numeracao} maxLength={60} onChange={txt('numeracao')} /></label>
          <label className="orc-campo">Peso líq.<input value={transporte.pesoLiquido} inputMode="decimal" onChange={txt('pesoLiquido')} /></label>
          <label className="orc-campo">Peso bruto<input value={transporte.pesoBruto} inputMode="decimal" onChange={txt('pesoBruto')} /></label>
        </div>
      </Secao>

      <Secao id="outros" aberta={aberta} alternar={alternar} titulo="Outros" opcional>
        <label className="orc-campo">Informações complementares da nota
          <textarea rows={3} maxLength={LIMITE_TEXTO} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
          <span className="nfe-contador">{observacoes.length} / {LIMITE_TEXTO}</span>
        </label>
        <label className="orc-campo">Informações adicionais de interesse do Fisco
          <textarea rows={3} maxLength={LIMITE_TEXTO} value={infoFisco} onChange={(e) => setInfoFisco(e.target.value)} />
          <span className="nfe-contador">{infoFisco.length} / {LIMITE_TEXTO}</span>
        </label>
        <div className="nfe-grade">
          <label className="orc-campo">Lançado por<input value={operador} readOnly /></label>
        </div>
      </Secao>

      <div className="nfe-total">Total {formatarMoeda(total)}</div>

      <div className="orc-rodape-acoes nfe-fim">
        {erro && <span className="orc-msg erro" role="alert">{erro}</span>}
        <button className="orc-btn orc-btn-sec" onClick={cancelar}>Cancelar</button>
        <button className="orc-btn orc-btn-sec" disabled={!completa} title={completa ? undefined : motivoBloqueio} onClick={() => concluir(null)}>Sem faturamento</button>
        <button className="orc-btn" disabled={!completa} title={completa ? undefined : motivoBloqueio} onClick={() => validar() && setModal('pagamento')}>Pagamento</button>
      </div>

      {modal && (
        <div className="pdv nfe-modais">
          {modal === 'pagamento' && (
            <ModalPagamento
              titulo="Pagamento da NF-e"
              subtotal={total}
              semAjustes
              aoConfirmar={(f) => concluir(f.pagamentos)}
              aoFechar={() => setModal(null)}
            />
          )}
          {modal === 'transmissao' && (
            <Modal titulo={`NF-e nº ${nfeSalva?.numero ?? ''} finalizada`} aoFechar={() => setModal(null)} largura={460}>
              <div className="pdv-modal-corpo nfe-opcoes">
                <button className="orc-btn orc-btn-sec" onClick={() => nfeSalva && !abrirPreviaNfe(nfeSalva) && setAviso('Permita pop-ups para ver a prévia.')}>Prévia da NF-e</button>
                <button className="orc-btn" onClick={() => setAviso('Transmissão à SEFAZ indisponível: ainda não há backend nem certificado digital. A NF-e ficou salva como Finalizada.')}>Transmitir NF-e</button>
                {aviso && <p className="orc-msg" role="status">{aviso}</p>}
              </div>
              <footer><button onClick={() => navigate('/fiscal/nfe')}>Voltar à listagem</button></footer>
            </Modal>
          )}
        </div>
      )}
    </div>
  );
};
