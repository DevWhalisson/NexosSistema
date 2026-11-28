import React, { useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, FileUp, PackagePlus, Pencil, Plus } from 'lucide-react';
import { listarProdutos } from '../../../services/produtoStorage';
import { listarFornecedores } from '../../../services/fornecedorStorage';
import { listarMovimentos } from '../../../services/movimentoEstoqueStorage';
import { formatarDataBr, formatarMoeda } from '../../../utils/produtoForm';
import type { PreenchimentoNota } from './EntradaNotaForm';
import '../EstoqueTelas.css';

const TAMANHO_MAX_XML = 2 * 1024 * 1024;
const digitos = (s: string) => s.replace(/\D/g, '');

/** Lê o XML da NF-e e casa fornecedor (CNPJ) e produtos (código de barras) com o cadastro. */
const lerXml = (xml: string): PreenchimentoNota | string => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return 'XML inválido.';
  const inf = doc.getElementsByTagName('infNFe')[0];
  if (!inf) return 'Não é um XML de NF-e (elemento infNFe não encontrado).';
  const t = (pai: Element | undefined, tag: string) => pai?.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';

  const chave = (inf.getAttribute('Id') ?? '').replace(/^NFe/, '');
  if (!/^\d{44}$/.test(chave)) return 'Chave de acesso inválida (esperados 44 dígitos).';
  const ide = inf.getElementsByTagName('ide')[0];
  const emit = inf.getElementsByTagName('emit')[0];
  const total = inf.getElementsByTagName('ICMSTot')[0];

  const avisos: string[] = [];
  const cnpj = t(emit, 'CNPJ') || t(emit, 'CPF');
  const fornecedor = listarFornecedores().find((f) => digitos(f.cpfCnpj) === cnpj);
  if (!fornecedor) avisos.push(`Fornecedor ${t(emit, 'xNome')} (${cnpj}) não cadastrado: selecione-o manualmente.`);

  const produtos = listarProdutos().filter((p) => p.ativo && p.controlarEstoque);
  const itens: PreenchimentoNota['itens'] = [];
  const semCadastro: string[] = [];
  for (const det of Array.from(inf.getElementsByTagName('det'))) {
    const prod = det.getElementsByTagName('prod')[0];
    const ean = t(prod, 'cEAN');
    const produto = /^\d{8,14}$/.test(ean) ? produtos.find((p) => p.codigoBarras === ean) : undefined;
    const quantidade = Number(t(prod, 'qCom'));
    const custo = Number(t(prod, 'vUnCom'));
    if (!produto || !(quantidade > 0) || !(custo >= 0) || itens.some((i) => i.produtoId === produto.id)) {
      semCadastro.push(t(prod, 'xProd') || 'item');
    } else {
      itens.push({ produtoId: produto.id, quantidade, custo });
    }
  }
  if (semCadastro.length) {
    avisos.push(`${semCadastro.length} item(ns) não incluído(s) (sem produto com o mesmo código de barras): ${semCadastro.slice(0, 3).join(', ')}.`);
  }

  const valor = (tag: string) => {
    const v = Number(t(total, tag));
    return v > 0 ? String(v) : '';
  };
  return {
    fornecedorId: fornecedor ? String(fornecedor.id) : '',
    numero: t(ide, 'nNF'),
    serie: t(ide, 'serie'),
    chave,
    emissao: (t(ide, 'dhEmi') || t(ide, 'dEmi')).slice(0, 10),
    itens,
    frete: valor('vFrete'),
    despesas: valor('vOutro'),
    desconto: valor('vDesc'),
    avisos,
  };
};

export const EntradaNota: React.FC = () => {
  const navigate = useNavigate();
  const sucesso = useLocation().state as string | null;
  const inputRef = useRef<HTMLInputElement>(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');

  // Cada nota lançada vira um movimento de ENTRADA por item, todos com o mesmo "documento".
  const notas = useMemo(() => {
    const porDoc = new Map<string, { documento: string; data: string; itens: number; total: number; usuario: string }>();
    for (const m of listarMovimentos().filter((m) => m.tipo === 'ENTRADA' && m.documento)) {
      const n = porDoc.get(m.documento) ?? { documento: m.documento, data: m.data, itens: 0, total: 0, usuario: m.usuario };
      n.itens += 1;
      n.total += m.quantidade * m.custoUnitario;
      porDoc.set(m.documento, n);
    }
    return [...porDoc.values()].sort((a, b) => b.data.localeCompare(a.data));
  }, []);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return notas.filter((n) => !termo || n.documento.toLowerCase().includes(termo));
  }, [notas, busca]);

  const importar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    if (arquivo.size > TAMANHO_MAX_XML) return setErro('Arquivo maior que 2 MB.');
    const r = lerXml(await arquivo.text());
    if (typeof r === 'string') return setErro(r);
    navigate('/estoque/entradas/nova', { state: r });
  };

  return (
    <div className="est-page">
      <div className="est-header">
        <button className="est-back" onClick={() => navigate('/estoque')} aria-label="Voltar">
          <ArrowLeft size={18} />
        </button>
        <div className="est-header-icon"><PackagePlus size={24} /></div>
        <div className="est-header-text">
          <h1 className="est-title">Entrada de nota</h1>
          <p className="est-subtitle">Notas fiscais de compra lançadas no estoque</p>
        </div>
        <div className="est-menu">
          <button className="est-btn" onClick={() => setMenuAberto((v) => !v)} aria-haspopup="menu" aria-expanded={menuAberto}>
            <Plus size={16} /> Cadastrar nota <ChevronDown size={14} />
          </button>
          {menuAberto && (
            <div className="est-menu-list" role="menu">
              <button role="menuitem" onClick={() => { setMenuAberto(false); inputRef.current?.click(); }}>
                <FileUp size={16} /> Importar XML
              </button>
              <button role="menuitem" onClick={() => navigate('/estoque/entradas/nova')}>
                <Pencil size={16} /> Entrada manual
              </button>
            </div>
          )}
        </div>
        <input ref={inputRef} type="file" accept=".xml,text/xml" hidden onChange={importar} />
      </div>

      {sucesso && <p className="est-msg ok" role="status">{sucesso}</p>}
      {erro && <p className="est-msg erro" role="alert">{erro}</p>}

      <div className="est-card est-grid">
        <label className="est-field est-wide">
          Buscar
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nº da nota ou fornecedor" />
        </label>
      </div>

      <div className="est-card est-scroll">
        <table className="est-table">
          <thead>
            <tr><th>Data</th><th>Nota</th><th className="est-num">Itens</th><th className="est-num">Valor</th><th>Lançada por</th></tr>
          </thead>
          <tbody>
            {lista.map((n) => (
              <tr key={n.documento}>
                <td>{formatarDataBr(n.data)}</td>
                <td>{n.documento}</td>
                <td className="est-num">{n.itens}</td>
                <td className="est-num">{formatarMoeda(n.total)}</td>
                <td>{n.usuario}</td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr><td colSpan={5} className="est-empty">
                {notas.length === 0 ? 'Nenhuma nota lançada. Clique em "Cadastrar nota" para começar.' : 'Nenhuma nota encontrada.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
