import { clientesData } from '../../../data/clientes';
import { totalItemNfe, totalNfe, totalProdutosNfe, type Nfe } from '../../../services/nfeStorage';
import { formatarMoeda, formatarNumero } from '../../../utils/produtoForm';

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dia = (iso: string) => iso.split('-').reverse().join('/');

/** Abre uma prévia da NF-e em outra guia. Não é um DANFE: sem chave de acesso, sem protocolo e sem valor fiscal. */
export const abrirPreviaNfe = (nfe: Nfe): boolean => {
  const cliente = clientesData.find((c) => c.id === nfe.clienteId);
  const linhas = nfe.itens
    .map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.codigo)}</td><td>${esc(i.descricao)}</td><td>${esc(i.unidade)}</td>
      <td class="d">${formatarNumero(i.quantidade, 2)}</td><td class="d">${formatarMoeda(i.preco)}</td><td class="d">${formatarMoeda(i.desconto)}</td><td class="d">${formatarMoeda(totalItemNfe(i))}</td></tr>`)
    .join('');
  const pagamentos = nfe.pagamentos.length
    ? nfe.pagamentos.map((p) => `<tr><td>${esc(p.forma)}</td><td class="d">${formatarMoeda(p.valor)}</td></tr>`).join('')
    : '<tr><td colspan="2">Sem faturamento</td></tr>';
  const t = nfe.transporte;

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prévia da NF-e ${nfe.numero}</title>
<style>
  body { max-width: 900px; margin: 16px auto; padding: 0 16px; font: 13px Arial, sans-serif; color: #000; }
  h1 { margin: 0; font-size: 20px; } h2 { margin: 16px 0 4px; font-size: 14px; border-bottom: 1px solid #000; }
  .aviso { margin: 8px 0; padding: 8px; font-weight: 700; text-align: center; color: #92400e; background: #fef3c7; border: 1px solid #f59e0b; }
  table { width: 100%; border-collapse: collapse; } th, td { padding: 4px; text-align: left; border-bottom: 1px solid #ccc; } .d { text-align: right; }
  p { margin: 3px 0; }
</style></head><body>
  <h1>NF-e nº ${nfe.numero} · Série ${nfe.serie}</h1>
  <p class="aviso">PRÉVIA — sem valor fiscal. Sem chave de acesso e sem protocolo de autorização.</p>
  <p>${esc(nfe.tipoOperacao)} · Natureza: ${esc(nfe.naturezaOperacao)} · CFOP ${esc(nfe.cfop)} · Finalidade: ${esc(nfe.finalidade)}</p>
  <p>${esc(nfe.destino)} · Consumidor final: ${nfe.consumidorFinal ? "Sim" : "Não"} · Atendimento: ${esc(nfe.indicadorPresenca)}${nfe.vendedor ? ` · Vendedor: ${esc(nfe.vendedor)}` : ""}</p>
  <p>Emissão: ${dia(nfe.dataEmissao)} · Saída: ${dia(nfe.dataSaida)} ${esc(nfe.horaSaida)}</p>
  <h2>Destinatário</h2>
  <p>${esc(nfe.destinatario)}${cliente ? ` · ${esc(cliente.cpfCnpj)} · IE/RG: ${esc(cliente.ie ?? cliente.rg ?? '')}` : ''}</p>
  <h2>Itens</h2>
  <table><thead><tr><th>#</th><th>Código</th><th>Descrição</th><th>Un.</th><th class="d">Qtd.</th><th class="d">Unitário</th><th class="d">Desconto</th><th class="d">Total</th></tr></thead><tbody>${linhas}</tbody></table>
  <h2>Totais</h2>
  <table>
    <tr><td>Produtos</td><td class="d">${formatarMoeda(totalProdutosNfe(nfe))}</td></tr>
    <tr><td>Frete</td><td class="d">${formatarMoeda(nfe.frete)}</td></tr>
    <tr><td>Seguro</td><td class="d">${formatarMoeda(nfe.seguro)}</td></tr>
    <tr><td>Despesas</td><td class="d">${formatarMoeda(nfe.despesas)}</td></tr>
    <tr><td>Desconto</td><td class="d">- ${formatarMoeda(nfe.descontoGeral)}</td></tr>
    <tr><td><b>Total da nota</b></td><td class="d"><b>${formatarMoeda(totalNfe(nfe))}</b></td></tr>
  </table>
  <h2>Transportador</h2>
  <p>${esc(t.nome || '-')} ${t.cpfCnpj ? `· ${esc(t.cpfCnpj)}` : ''} · Frete por conta: ${esc(t.freteConta)}</p>
  <p>Volumes: ${esc(t.volumes || '-')} · Espécie: ${esc(t.especie || '-')} · Marca: ${esc(t.marca || '-')} · Peso bruto/líquido: ${esc(t.pesoBruto || '-')} / ${esc(t.pesoLiquido || '-')}</p>
  <h2>Pagamento</h2>
  <table>${pagamentos}</table>
  ${nfe.documentosVinculados.length ? `<h2>Notas referenciadas</h2>${nfe.documentosVinculados.map((d) => `<p>${esc(d.tipo)} · ${esc(d.chave)}</p>`).join('')}` : ''}
  ${nfe.observacoes ? `<h2>Informações complementares</h2><p>${esc(nfe.observacoes)}</p>` : ''}
  ${nfe.infoFisco ? `<h2>Informações de interesse do Fisco</h2><p>${esc(nfe.infoFisco)}</p>` : ""}
</body></html>`;

  const janela = window.open('', '_blank');
  if (!janela) return false; // bloqueador de pop-up
  janela.document.write(html);
  janela.document.close();
  return true;
};
