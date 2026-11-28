import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Filter, Search, ShoppingBag } from 'lucide-react';
import { listarVendas, TIPOS_VENDA, type TipoVenda } from '../../../services/vendaStorage';
import { formatarMoeda } from '../../../utils/produtoForm';
import './ListagemVendas.css';

const CLASSE_TIPO: Record<TipoVenda, string> = { 'NFC-e': 'nfce', 'NF-e': 'nfe', Pedido: 'pedido', Orçamento: 'orcamento' };

export const ListagemVendas: React.FC = () => {
  const navigate = useNavigate();
  const [vendas, setVendas] = useState(() => listarVendas());
  const [tipo, setTipo] = useState<TipoVenda | ''>('');
  const [busca, setBusca] = useState('');
  const [menu, setMenu] = useState<'vender' | 'filtro' | null>(null);

  // O PDV roda em outra guia: atualiza quando ela grava uma venda ou quando esta guia volta ao foco.
  useEffect(() => {
    const atualizar = () => setVendas(listarVendas());
    window.addEventListener('storage', atualizar);
    window.addEventListener('focus', atualizar);
    return () => {
      window.removeEventListener('storage', atualizar);
      window.removeEventListener('focus', atualizar);
    };
  }, []);

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return vendas.filter(
      (v) => (!tipo || v.tipo === tipo) && (!t || String(v.numero) === t || v.cliente.toLowerCase().includes(t) || v.operador.toLowerCase().includes(t))
    );
  }, [vendas, tipo, busca]);

  // Pedido e NFC-e são feitos no PDV (guia própria); orçamento e NF-e têm módulo próprio.
  const vender = (t: TipoVenda) => {
    setMenu(null);
    if (t === "Pedido" || t === "NFC-e") window.open("/fiscal/pdv", "_blank");
    else navigate(t === "Orçamento" ? "/fiscal/orcamentos" : "/fiscal/nfe");
  };

  useEffect(() => {
    if (!menu) return;
    const fechar = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element).closest(".lv-menu-wrap")) setMenu(null);
    };
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", fechar);
    return () => { document.removeEventListener("mousedown", fechar); document.removeEventListener("keydown", fechar); };
  }, [menu]);

  return (
    <div className="lv-page">
      <div className="lv-header">
        <button className="lv-back" onClick={() => navigate('/fiscal')} aria-label="Voltar"><ArrowLeft size={18} /></button>
        <div className="lv-header-icon"><ShoppingBag size={24} /></div>
        <div>
          <h1 className="lv-title">Listagem de vendas</h1>
          <p className="lv-subtitle">NFC-e, pedidos, orçamentos e NF-e</p>
        </div>
        <div className="lv-menu-wrap lv-vender">
          <button className="lv-btn" aria-haspopup="menu" aria-expanded={menu === "vender"} onClick={() => setMenu(menu === "vender" ? null : "vender")}>
            Vender <ChevronDown size={16} />
          </button>
          {menu === "vender" && (
            <ul className="lv-menu" role="menu">
              {TIPOS_VENDA.map((t) => <li key={t}><button role="menuitem" onClick={() => vender(t)}>{t}</button></li>)}
            </ul>
          )}
        </div>
      </div>

      <div className="lv-card">
        <div className="lv-filtros">
          <div className="lv-menu-wrap">
            <button className={`lv-funil${tipo ? " ativo" : ""}`} aria-haspopup="menu" aria-expanded={menu === "filtro"} onClick={() => setMenu(menu === "filtro" ? null : "filtro")}>
              <Filter size={16} /> {tipo || "Filtrar"}
            </button>
            {menu === "filtro" && (
              <ul className="lv-menu" role="menu">
                {(["", ...TIPOS_VENDA] as const).map((t) => (
                  <li key={t || "todas"}>
                    <button role="menuitemradio" aria-checked={tipo === t} className={tipo === t ? "ativo" : ""} onClick={() => { setTipo(t); setMenu(null); }}>{t || "Todas"}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="lv-busca">
            <Search size={16} />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Número, cliente ou operador" aria-label="Buscar venda" />
          </label>
        </div>

        <div className="lv-scroll"><table className="lv-table">
          <thead>
            <tr><th>Nº</th><th>Data</th><th>Tipo</th><th>Cliente</th><th>Itens</th><th>Pagamento</th><th>Operador</th><th className="d">Total</th></tr>
          </thead>
          <tbody>
            {filtradas.map((v) => (
              <tr key={v.id}>
                <td>{v.numero}</td>
                <td>{new Date(v.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td><span className={`lv-tipo lv-tipo-${CLASSE_TIPO[v.tipo]}`}>{v.tipo}</span></td>
                <td>{v.cliente || '-'}</td>
                <td>{v.itens}</td>
                <td>{v.pagamentos.join(', ') || '-'}</td>
                <td>{v.operador}</td>
                <td className="d">{formatarMoeda(v.total)}</td>
              </tr>
            ))}
            {filtradas.length === 0 && (
              <tr><td colSpan={8} className="lv-vazio">{vendas.length ? 'Nenhuma venda encontrada para o filtro.' : 'Nenhuma venda registrada ainda.'}</td></tr>
            )}
          </tbody>
        </table></div>

      </div>
    </div>
  );
};
