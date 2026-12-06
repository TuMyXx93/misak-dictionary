/**
 * Fixtures del cliente de API para tests
 * Spec 003 / Spec 019: réplica de la forma que devuelve el backend, basada en el
 * contenido sembrado (6 campos activos C1..C6, "ya" con jerarquía completa y "tusrmera" con términos directos).
 */

import type { ApiHomeSlot, ApiSemanticField } from '@/services/dictionaryApi';

const API_HOME_SLOTS: ApiHomeSlot[] = [
  {
    id: '1',
    clave: 'ya',
    etiqueta: 'Ya',
    posicion: 1,
    campo: {
      id: '1',
      codigo: 'C1',
      slug: 'ya',
      namtrikTermino: 'Ya',
      espanolTermino: 'La casa',
      espanolDescripcion: 'El hogar y el fogón central de la vida Misak.',
    },
  },
  {
    id: '2',
    clave: 'ya-tul',
    etiqueta: 'Ya tul',
    posicion: 2,
    campo: {
      id: '2',
      codigo: 'C2',
      slug: 'ya-tul',
      namtrikTermino: 'Ya tul',
      espanolTermino: 'La huerta',
      espanolDescripcion: 'El cultivo cercano a la casa.',
    },
  },
  {
    id: '3',
    clave: 'tra-tul',
    etiqueta: 'Tra tul',
    posicion: 3,
    campo: {
      id: '3',
      codigo: 'C3',
      slug: 'tra-tul',
      namtrikTermino: 'Tra tul',
      espanolTermino: 'La huerta lejana',
      espanolDescripcion: 'Cultivos distantes.',
    },
  },
  {
    id: '4',
    clave: 'kau-ushamera',
    etiqueta: 'Kau ushamera',
    posicion: 4,
    campo: {
      id: '4',
      codigo: 'C4',
      slug: 'kau-ushamera',
      namtrikTermino: 'Kau ushamera',
      espanolTermino: 'Los animales originarios',
      espanolDescripcion: 'Fauna silvestre.',
    },
  },
  {
    id: '5',
    clave: 'tusrmera',
    etiqueta: 'Tusrmera',
    posicion: 5,
    campo: {
      id: '5',
      codigo: 'C5',
      slug: 'tusrmera',
      namtrikTermino: 'Tusrmera',
      espanolTermino: 'Las plantas',
      espanolDescripcion: 'Árboles, frailejones de páramo, helechos y flora silvestre.',
    },
  },
  {
    id: '6',
    clave: 'namui-nu-piro',
    etiqueta: 'Namui nu pirɵ',
    posicion: 6,
    campo: {
      id: '6',
      codigo: 'C6',
      slug: 'namui-nu-piro',
      namtrikTermino: 'Namui nu pirɵ',
      espanolTermino: 'Nuestro territorio',
      espanolDescripcion: 'Cordilleras, lagunas sagradas, ríos y suelos del territorio Misak.',
    },
  },
];

const API_FIELD_YA: ApiSemanticField = {
  id: '1',
  slug: 'ya',
  namtrikTermino: 'Ya',
  espanolTermino: 'La Casa',
  namtrikDescripcion:
    'El campo de la casa representa el núcleo de la vida Misak. El fogón, central en la cultura.',
  espanolDescripcion: 'El hogar y el fogón central de la vida Misak.',
  subcampos: [
    {
      id: '1',
      slug: 'namui',
      namtrikTermino: 'Namui',
      espanolTermino: 'Fogón',
      namtrikDescripcion: 'El fogón central de la casa Misak.',
      espanolDescripcion: 'El fogón central de la casa Misak.',
      microcampos: [
        {
          id: '1',
          slug: 'kawe',
          namtrikTermino: 'Kawe',
          espanolTermino: 'Utensilios del fogón',
          namtrikDescripcion: 'Instrumentos tradicionales para cocinar.',
          espanolDescripcion: 'Instrumentos tradicionales para cocinar.',
          subniveles: [
            {
              id: '10',
              slug: 'bordes',
              codigo: 'C1.S1.M1.1',
              profundidad: 1,
              namtrikTermino: null,
              espanolTermino: 'Bordes',
              namtrikDescripcion: null,
              espanolDescripcion: 'Partes del borde de la olla.',
              palabrasM1: [],
              subniveles: [
                {
                  id: '11',
                  slug: 'borde-interior',
                  codigo: 'C1.S1.M1.1.1',
                  profundidad: 2,
                  namtrikTermino: null,
                  espanolTermino: 'Interior del borde',
                  namtrikDescripcion: null,
                  espanolDescripcion: null,
                  palabrasM1: [
                    {
                      palabra: {
                        id: '3',
                        namtrikTermino: 'Pɵrɵ',
                        espanolTermino: 'Borde interior',
                        namtrikDescripcion: null,
                        espanolDescripcion: null,
                      },
                    },
                  ],
                },
              ],
            },
          ],
          palabrasM1: [
            {
              palabra: {
                id: '1',
                namtrikTermino: 'Sruik',
                espanolTermino: 'Olla de barro',
                namtrikDescripcion: null,
                espanolDescripcion: null,
              },
            },
            {
              palabra: {
                id: '2',
                namtrikTermino: 'Pɵta',
                espanolTermino: 'Plato hondo',
                namtrikDescripcion: null,
                espanolDescripcion: null,
              },
            },
          ],
        },
      ],
    },
    {
      id: '2',
      slug: 'ya-namɵ',
      namtrikTermino: 'Ya Namɵ',
      espanolTermino: 'Espacios de la casa',
      namtrikDescripcion: 'Los espacios que conforman la vivienda Misak.',
      espanolDescripcion: 'Los espacios que conforman la vivienda Misak.',
      microcampos: [],
    },
  ],
};

const API_FIELD_YA_TUL: ApiSemanticField = {
  id: '2',
  slug: 'ya-tul',
  namtrikTermino: 'Ya Tul',
  espanolTermino: 'La Huerta',
  namtrikDescripcion: 'La huerta es el cultivo cercano a la casa.',
  espanolDescripcion: 'El cultivo cercano a la casa.',
  subcampos: [],
};

const API_FIELDS_ALL: ApiSemanticField[] = [
  API_FIELD_YA,
  API_FIELD_YA_TUL,
  {
    id: '4',
    codigo: 'C4',
    slug: 'kau-ushamera',
    namtrikTermino: 'Kau ushamera',
    espanolTermino: 'Los animales originarios',
    namtrikDescripcion: 'La fauna que habita el territorio Misak.',
    espanolDescripcion: 'La fauna que habita el territorio Misak.',
    subcampos: [],
  },
  {
    id: '5',
    codigo: 'C5',
    slug: 'tusrmera',
    namtrikTermino: 'Tusrmera',
    espanolTermino: 'Las plantas',
    namtrikDescripcion: 'Flora silvestre del territorio Misak.',
    espanolDescripcion: 'Árboles, frailejones de páramo y plantas nativas.',
    sentidos: [
      {
        id: '501',
        codigo: 'C5.E001',
        posicion: 1,
        tipo: 'estandar',
        namtrikTermino: 'Muin tusr',
        espanolTermino: 'Frailejón',
        espanolGlosa: 'Frailejón',
        nombreCientifico: 'Espeletia',
        formas: [
          {
            orden: 1,
            lema: 'Muin tusr',
            categoriaGramatical: 's.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
      },
    ],
    subcampos: [],
  },
  {
    id: '6',
    codigo: 'C6',
    slug: 'namui-nu-piro',
    namtrikTermino: 'Namui nu pirɵ',
    espanolTermino: 'Nuestro territorio',
    namtrikDescripcion: 'Cordilleras, lagunas sagradas y ríos.',
    espanolDescripcion: 'El territorio ancestral Misak.',
    subcampos: [
      {
        id: '61',
        codigo: 'C6.S1',
        slug: 'piu',
        namtrikTermino: 'Piu',
        espanolTermino: 'El agua',
        namtrikDescripcion: null,
        espanolDescripcion: 'Lagunas sagradas y fuentes hídricas.',
        microcampos: [],
      },
    ],
  },
];

/** Mock por defecto del cliente de API (éxito) */
export const apiClientMockOk = {
  fetchPublicStatus: async () => ({
    publicAccessEnabled: true,
    previewAllowed: false,
    message: 'El diccionario público está disponible.',
  }),
  fetchSemanticFields: async () => API_FIELDS_ALL,
  fetchSemanticFieldBySlug: async (slug: string) =>
    API_FIELDS_ALL.find((f) => f.slug === slug) ?? API_FIELDS_ALL[0],
  fetchHomeSlots: async () => API_HOME_SLOTS,
  fetchSearch: async () => ({
    data: [
      {
        id: '1',
        namtrikTermino: 'Sruik',
        espanolTermino: 'Olla de barro',
        microcampos: [
          {
            microcampo: {
              id: '1',
              slug: 'kawe',
              namtrikTermino: 'Kawe',
              subcampoSemantico: {
                id: '1',
                slug: 'namui',
                namtrikTermino: 'Namui',
                campoSemantico: { id: '1', slug: 'ya', namtrikTermino: 'Ya' },
              },
            },
          },
        ],
      },
    ],
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
  }),
};
