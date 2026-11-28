import { formatarMoeda, formatarNumero } from '../../../utils/produtoForm';
import { valorItem, type Venda } from './PdvModais';

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Imprime o cupom da venda finalizada num iframe oculto (sem abrir outra guia). */
export const imprimirVenda = (venda: Venda, operador: string) => {
  const f = venda.finalizada;
  if (!f) return;
  const nfce = f.tipo === 'NFC-e';
  const linhas = venda.itens
    .map((i, n) => `<tr><td colspan="3">${n + 1}. ${esc(i.produto.descricao)}</td></tr>
      <tr><td>${formatarNumero(i.quantidade, 2)} x ${formatarMoeda(i.produto.preco)}</td><td></td><td class="d">${formatarMoeda(valorItem(i))}</td></tr>`)
    .join('');
  const pagamentos = f.pagamentos.map((p) => `<tr><td>${esc(p.forma)}</td><td class="d">${formatarMoeda(p.valor)}</td></tr>`).join('');

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${f.tipo}</title>
<style>
  body { width: 76mm; margin: 0 auto; font: 12px Arial, sans-serif; color: #000; }
  h1 { margin: 6px 0 2px; font-size: 16px; text-align: center; }
  p { margin: 2px 0; } .c { text-align: center; } .aviso { margin: 6px 0; font-size: 10px; text-align: center; }
  table { width: 100%; border-collapse: collapse; } .d { text-align: right; }
  hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
  @page { margin: 4mm; }
</style></head><body>
  <h1>NEXOS</h1>
  <p class="c"><b>${nfce ? 'NFC-e' : 'PEDIDO'}</b></p>
  <p class="aviso">${nfce ? 'Emissão fiscal ainda não integrada: sem chave de acesso e sem protocolo de autorização.' : 'Sem valor fiscal'}</p>
  <p>${new Date().toLocaleString('pt-BR')} · Operador: ${esc(operador)}</p>
  ${venda.cliente ? `<p>Cliente: ${esc(venda.cliente.nome)} (${esc(venda.cliente.cpfCnpj)})</p>` : ''}
  <hr><table>${linhas}</table><hr>
  <table>
    <tr><td>Subtotal</td><td class="d">${formatarMoeda(f.subtotal)}</td></tr>
    ${f.desconto ? `<tr><td>Desconto</td><td class="d">- ${formatarMoeda(f.desconto)}</td></tr>` : ''}
    ${f.acrescimo ? `<tr><td>Acréscimo</td><td class="d">+ ${formatarMoeda(f.acrescimo)}</td></tr>` : ''}
    <tr><td><b>Total</b></td><td class="d"><b>${formatarMoeda(f.total)}</b></td></tr>
  </table><hr>
  <table>${pagamentos}${f.troco ? `<tr><td>Troco</td><td class="d">${formatarMoeda(f.troco)}</td></tr>` : ''}</table>
  ${venda.observacoes ? `<hr><p>Obs.: ${esc(venda.observacoes)}</p>` : ''}
</body></html>`;

  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000); // dá tempo da caixa de impressão ler o conteúdo
  };
  document.body.appendChild(frame);
};
