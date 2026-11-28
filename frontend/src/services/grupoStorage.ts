import type { GrupoProduto } from '../types';
import { GRUPOS_PRODUTO } from '../data/produtos';
import { listarProdutos } from './produtoStorage';

/** Grupos cadastrados pelo usuário em `localStorage`; os de GRUPOS_PRODUTO são o padrão fixo. */
const STORAGE_KEY = 'erp-grupos-registros';

export interface ResultadoGrupo {
  success: boolean;
  error?: string;
}

const lerPersonalizados = (): GrupoProduto[] | null => {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return [];
    const dados: unknown = JSON.parse(bruto);
    if (!Array.isArray(dados)) return null;
    const validos = dados.filter(
      (g): g is GrupoProduto =>
        typeof g?.codigo === 'string' && typeof g?.descricao === 'string'
    );
    return validos.length === dados.length ? validos : null;
  } catch {
    return null;
  }
};

export const listarGrupos = (): GrupoProduto[] => [
  ...GRUPOS_PRODUTO,
  ...(lerPersonalizados() ?? []),
];

export const ehGrupoPadrao = (codigo: string): boolean =>
  GRUPOS_PRODUTO.some((g) => g.codigo === codigo);

const gravar = (grupos: GrupoProduto[]): ResultadoGrupo => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(grupos));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar no armazenamento local.' };
  }
};

const gerarCodigo = (descricao: string): string =>
  descricao
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const cadastrarGrupo = (descricaoBruta: string): ResultadoGrupo => {
  const descricao = descricaoBruta.trim();
  if (!descricao) return { success: false, error: 'Informe a descrição do grupo.' };
  const codigo = gerarCodigo(descricao);
  if (!codigo) return { success: false, error: 'A descrição deve conter letras ou números.' };

  const personalizados = lerPersonalizados();
  // Dado ilegível: não sobrescreve para não perder grupos já gravados.
  if (personalizados === null) {
    return { success: false, error: 'Os grupos armazenados estão corrompidos. Nada foi gravado.' };
  }
  const existe = [...GRUPOS_PRODUTO, ...personalizados].some(
    (g) => g.codigo === codigo || g.descricao.toLowerCase() === descricao.toLowerCase()
  );
  if (existe) return { success: false, error: 'Já existe um grupo com esta descrição.' };

  return gravar([...personalizados, { codigo, descricao }]);
};

/** Altera só a descrição: o código permanece, pois os produtos o referenciam. */
export const atualizarGrupo = (codigo: string, descricaoBruta: string): ResultadoGrupo => {
  const descricao = descricaoBruta.trim();
  if (!descricao) return { success: false, error: 'Informe a descrição do grupo.' };
  if (ehGrupoPadrao(codigo)) {
    return { success: false, error: 'Grupos padrão do sistema não podem ser editados.' };
  }
  const personalizados = lerPersonalizados();
  if (personalizados === null) {
    return { success: false, error: 'Os grupos armazenados estão corrompidos. Nada foi gravado.' };
  }
  if (!personalizados.some((g) => g.codigo === codigo)) {
    return { success: false, error: 'Grupo não encontrado.' };
  }
  const duplicado = [...GRUPOS_PRODUTO, ...personalizados].some(
    (g) => g.codigo !== codigo && g.descricao.toLowerCase() === descricao.toLowerCase()
  );
  if (duplicado) return { success: false, error: 'Já existe um grupo com esta descrição.' };

  return gravar(personalizados.map((g) => (g.codigo === codigo ? { ...g, descricao } : g)));
};

export const excluirGrupo =(codigo: string): ResultadoGrupo => {
  if (ehGrupoPadrao(codigo)) {
    return { success: false, error: 'Grupos padrão do sistema não podem ser excluídos.' };
  }
  const personalizados = lerPersonalizados();
  if (personalizados === null) {
    return { success: false, error: 'Os grupos armazenados estão corrompidos. Nada foi gravado.' };
  }
  const emUso = listarProdutos().filter((p) => p.grupo === codigo).length;
  if (emUso > 0) {
    return { success: false, error: `Grupo em uso por ${emUso} produto(s). Altere-os antes de excluir.` };
  }
  return gravar(personalizados.filter((g) => g.codigo !== codigo));
};
