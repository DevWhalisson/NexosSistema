import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Search, ShieldAlert } from 'lucide-react';
import {
  consultarSefaz,
  JUSTIFICATIVA_MIN,
  listarNotasRecebidas,
  manifestarNota,
  manifestoLegivel,
  MANIFESTACOES,
} from '../../../services/manifestoStorage';
import type { Manifestacao } from '../../../services/manifestoStorage';
import { formatarDataBr, formatarMoeda } from '../../../utils/produtoForm';
import '../EstoqueTelas.css';

type Acao = Exclude<Manifestacao, 'SEM_MANIFESTACAO'>;

const TAG: Record<Manifestacao, string> = {
  SEM_MANIFESTACAO: 'neutro',
  CIENCIA: 'alerta',
  CONFIRMADA: 'ok',
  DESCONHECIDA: 'zero',
  NAO_REALIZADA: 'zero',
};

const cnpj = (d: string) =>
  d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d;

export const ManifestoDestinatario: React.FC = () => {
  const navigate = useNavigate();
  const [consultando, setConsultando] = useState(false);
  const [notas, setNotas] = useState(() => listarNotasRecebidas());
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'' | Manifestacao>('');
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);

  const atualizar = () => setNotas(listarNotasRecebidas());

  const consultar = async () => {
    setConsultando(true);
    const r = await consultarSefaz();
    setConsultando(false);
    atualizar();
    const partes = [`${r.importadas} nova(s) nota(s)`];
    if (r.duplicadas) partes.push(`${r.duplicadas} já existente(s)`);
    setMensagem({ texto: r.error ?? partes.join(' · '), erro: Boolean(r.error) });
  };

  const manifestar = (chave: string, acao: Acao) => {
    let justificativa = '';
    if (acao === 'NAO_REALIZADA') {
      const resposta = window.prompt(`Justificativa da operação não realizada (mínimo ${JUSTIFICATIVA_MIN} caracteres):`);
      if (resposta === null) return;
      justificativa = resposta;
    }
    const r = manifestarNota(chave, acao, justificativa);
    if (r.success) atualizar();
    setMensagem({
      texto: r.success ? `${MANIFESTACOES[acao].rotulo} registrada. Envio à SEFAZ pendente.` : r.error ?? 'Falha ao registrar.',
      erro: !r.success,
    });
  };

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return notas.filter(
      (n) =>
        (!filtro || n.manifestacao === filtro) &&
        (!termo ||
          n.emitenteNome.toLowerCase().includes(termo) ||
          n.numero.includes(termo) ||
          n.chave.includes(termo) ||
          n.emitenteDoc.includes(termo.replace(/\D/g, '') || '\u0000'))
    );
  }, [notas, busca, filtro]);

  const semManifestacao = notas.filter((n) => n.manifestacao === 'SEM_MANIFESTACAO').length;
  const pendentesEnvio = notas.length - semManifestacao;

  return (
    <div className="est-page">
      <div className="est-header">
        <button className="est-back" onClick={() => navigate('/estoque')} aria-label="Voltar">
          <ArrowLeft size={18} />
        </button>
        <div className="est-header-icon"><FileText size={24} /></div>
        <div className="est-header-text">
          <h1 className="est-title">Manifesto do destinatário (MD-e)</h1>
          <p className="est-subtitle">Notas emitidas contra a empresa e manifestação do destinatário</p>
        </div>
        <button className="est-btn" onClick={consultar} disabled={consultando}>
          <Search size={16} /> {consultando ? 'Consultando…' : 'Consultar na SEFAZ'}
        </button>
      </div>

      <section className="est-card est-aviso">
        <ShieldAlert size={22} />
        <div>
          <b>Consulta pelo certificado digital da empresa</b>
          <p>
            Ao consultar, o servidor busca na SEFAZ (NFeDistribuicaoDFe) as notas emitidas contra o CNPJ do certificado
            A1/A3 da empresa. As manifestações ficam registradas aqui até o envio do evento à SEFAZ.
          </p>
        </div>
      </section>

      {!manifestoLegivel() && (
        <p className="est-msg erro" role="alert">
          Os dados do manifesto salvos neste navegador estão corrompidos e não puderam ser lidos.
        </p>
      )}
      {mensagem && (
        <p className={`est-msg ${mensagem.erro ? 'erro' : 'ok'}`} role={mensagem.erro ? 'alert' : 'status'}>
          {mensagem.texto}
        </p>
      )}

      <div className="est-kpis">
        <div className="est-card est-kpi"><span>Notas recebidas</span><b>{notas.length}</b></div>
        <div className="est-card est-kpi"><span>Sem manifestação</span><b>{semManifestacao}</b></div>
        <div className="est-card est-kpi"><span>Manifestações pendentes de envio</span><b>{pendentesEnvio}</b></div>
      </div>

      <div className="est-card est-grid">
        <label className="est-field est-wide">
          Buscar
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Emitente, CNPJ, nº da nota ou chave" />
        </label>
        <label className="est-field">
          Manifestação
          <select value={filtro} onChange={(e) => setFiltro(e.target.value as '' | Manifestacao)}>
            <option value="">Todas</option>
            {(Object.keys(MANIFESTACOES) as Manifestacao[]).map((m) => (
              <option key={m} value={m}>{MANIFESTACOES[m].rotulo}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="est-card est-scroll">
        <table className="est-table">
          <thead>
            <tr>
              <th>Emissão</th><th>Emitente</th><th>CNPJ</th><th>Nº / Série</th>
              <th className="est-num">Valor</th><th>Chave de acesso</th><th>Manifestação</th><th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((n) => {
              const conclusiva = n.manifestacao !== 'SEM_MANIFESTACAO' && n.manifestacao !== 'CIENCIA';
              return (
                <tr key={n.chave}>
                  <td>{formatarDataBr(n.emissao)}</td>
                  <td>{n.emitenteNome}</td>
                  <td>{cnpj(n.emitenteDoc)}</td>
                  <td>{n.numero}{n.serie ? ` / ${n.serie}` : ''}</td>
                  <td className="est-num">{formatarMoeda(n.valor)}</td>
                  <td title={n.chave}>{n.chave.slice(0, 8)}…{n.chave.slice(-6)}</td>
                  <td>
                    <span className={`est-tag ${TAG[n.manifestacao]}`} title={n.justificativa || undefined}>
                      {MANIFESTACOES[n.manifestacao].rotulo}
                    </span>
                    {!n.protocolada && <span className="est-tag neutro" title="XML sem protocolo de autorização"> Sem protocolo</span>}
                  </td>
                  <td>
                    {conclusiva ? (
                      <span className="est-hint">Pendente de envio</span>
                    ) : (
                      <select
                        className="est-select-acao"
                        value=""
                        aria-label={`Manifestar nota ${n.numero}`}
                        onChange={(e) => e.target.value && manifestar(n.chave, e.target.value as Acao)}
                      >
                        <option value="">Manifestar…</option>
                        {n.manifestacao === 'SEM_MANIFESTACAO' && <option value="CIENCIA">Ciência da operação</option>}
                        <option value="CONFIRMADA">Confirmar operação</option>
                        <option value="DESCONHECIDA">Desconhecer operação</option>
                        <option value="NAO_REALIZADA">Operação não realizada</option>
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
            {lista.length === 0 && (
              <tr><td colSpan={8} className="est-empty">
                {notas.length === 0 ? 'Nenhuma nota recebida. Clique em "Consultar na SEFAZ" para buscar.' : 'Nenhuma nota encontrada.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
