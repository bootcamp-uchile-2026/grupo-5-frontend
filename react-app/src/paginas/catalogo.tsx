import { useSearchParams } from "react-router-dom";
import { Desplegable } from "../componentes/Desplegable";
import { EstadoCarga } from "../componentes/EstadoCarga";
import { FiltroPrecio } from "../componentes/FiltroPrecio";
import { Footer } from "../componentes/Footer";
import { Icono } from "../componentes/Icono";
import { MensajeError } from "../componentes/MensajeError";
import { RutaNavegacion, type ElementoRuta } from "../componentes/RutaNavegacion";
import { TarjetaProducto } from "../componentes/TarjetaProducto";
import { usePeticion } from "../componentes/usePeticion";
import { useTituloPagina } from "../componentes/useTituloPagina";
import {
  generos as gruposGenero,
  grupoDeGenero,
  rutaDeGrupo,
  rutaDeGenero,
} from "../datos/generos";
import {
  buscarCatalogoPorGrupo,
  buscarLibros,
  obtenerOpcionesFiltro,
  type CatalogoDeGrupo,
  type FiltrosCatalogo,
} from "../servicios/catalogoServicio";
import type { FormatoLibro, OrdenLibros } from "../tipos/libro";
import { NOMBRES_FORMATO, propsDeTarjeta } from "../utils/libros";
import "../estilos/catalogo.css";

// Wireframe Catálogo (Figma: Wireframes Desktop, node 1622:7933).
// Los filtros y la página viven en la URL: q, genero, grupo, orden, formato,
// stock, descuento, precioMin, precioMax, pagina y (repetibles) subgenero,
// autor y editorial. Los filtros los resuelve catalogoServicio.ts.

const LARGO_MINIMO_BUSQUEDA = 2;

// Textos del UI Kit (Filtros Catálogo). "Z-A" y "Más recomendado" no
// existen en la API, así que no se ofrecen.
const ORDENES: { valor: OrdenLibros | ""; texto: string }[] = [
  { valor: "", texto: "Más relevantes" },
  { valor: "novedades", texto: "Novedades" },
  { valor: "mas_vendidos", texto: "Más vendidos" },
  { valor: "mejor_calificados", texto: "Mejor calificados" },
  { valor: "mas_comentados", texto: "Más comentados" },
  { valor: "mayor_descuento", texto: "Mayor descuento" },
  { valor: "titulo", texto: "Alfabéticamente, A-Z" },
  { valor: "precio_asc", texto: "Precio, menor a mayor" },
  { valor: "precio_desc", texto: "Precio, mayor a menor" },
];

const esOrden = (valor: string): valor is OrdenLibros =>
  ORDENES.some((orden) => orden.valor === valor && valor !== "");
const esFormato = (valor: string): valor is FormatoLibro => valor in NOMBRES_FORMATO;

// Botones de página: todas si son pocas; si no, primera, última y vecinas
function paginasVisibles(actual: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, indice) => indice + 1);
  const vecinas = [actual - 1, actual, actual + 1].filter(
    (pagina) => pagina > 1 && pagina < total,
  );
  return [
    1,
    ...(vecinas[0] > 2 ? ["…" as const] : []),
    ...vecinas,
    ...(vecinas[vecinas.length - 1] < total - 1 ? ["…" as const] : []),
    total,
  ];
}

function Catalogo() {
  const [searchParams, setSearchParams] = useSearchParams();
  const consulta = (searchParams.get("q") ?? "").trim();
  const genero = searchParams.get("genero") ?? "";
  const grupoParametro = searchParams.get("grupo") ?? "";
  const grupoSeleccionado = gruposGenero.find((grupo) => grupo.titulo === grupoParametro);
  const ordenParametro = searchParams.get("orden") ?? "";
  const formatoParametro = searchParams.get("formato") ?? "";
  const soloEnStock = searchParams.get("stock") === "si";
  const soloOfertas = searchParams.get("descuento") === "si";
  const subgeneros = searchParams.getAll("subgenero");
  const autores = searchParams.getAll("autor");
  const editoriales = searchParams.getAll("editorial");
  const precioMin = Number(searchParams.get("precioMin")) || undefined;
  const precioMax = Number(searchParams.get("precioMax")) || undefined;
  const pagina = Math.max(1, Math.floor(Number(searchParams.get("pagina")) || 1));
  const busquedaCorta = consulta.length > 0 && consulta.length < LARGO_MINIMO_BUSQUEDA;

  const filtros: FiltrosCatalogo = {
    q: consulta || undefined,
    genero: genero || undefined,
    autores,
    formato: esFormato(formatoParametro) ? formatoParametro : undefined,
    soloEnStock,
    precioMin,
    precioMax,
    orden: esOrden(ordenParametro) ? ordenParametro : undefined,
    subgeneros,
    editoriales,
    soloOfertas,
  };
  const ambito = { q: filtros.q, genero: filtros.genero };

  const resultados = usePeticion(
    () =>
      grupoSeleccionado || busquedaCorta
        ? Promise.resolve({ libros: [], total: 0, pagina: 1, totalPaginas: 0 })
        : buscarLibros(filtros, pagina),
    JSON.stringify([filtros, pagina, busquedaCorta, grupoSeleccionado?.titulo]),
  );
  const opciones = usePeticion(
    () =>
      grupoSeleccionado || busquedaCorta
        ? Promise.resolve({ subgeneros: [], autores: [], editoriales: [], precios: [] })
        : obtenerOpcionesFiltro(ambito),
    JSON.stringify([ambito, busquedaCorta, grupoSeleccionado?.titulo]),
  );
  const resultadoGrupo = usePeticion<CatalogoDeGrupo | undefined>(
    () => {
      if (!grupoSeleccionado) return Promise.resolve(undefined);
      if (busquedaCorta) {
        return Promise.resolve({
          pagina: { libros: [], total: 0, pagina: 1, totalPaginas: 0 },
          opciones: { subgeneros: [], autores: [], editoriales: [], precios: [] },
        });
      }
      return buscarCatalogoPorGrupo(grupoSeleccionado, filtros, pagina);
    },
    JSON.stringify([grupoSeleccionado?.titulo, filtros, pagina, busquedaCorta]),
  );

  // Cambia la URL; cualquier cambio de filtro vuelve a la página 1
  function cambiarParametros(cambiar: (parametros: URLSearchParams) => void) {
    setSearchParams(
      (actuales) => {
        const siguientes = new URLSearchParams(actuales);
        cambiar(siguientes);
        siguientes.delete("pagina");
        return siguientes;
      },
      { replace: true },
    );
  }

  function actualizarParametro(nombre: string, valor: string) {
    cambiarParametros((parametros) => {
      if (valor) parametros.set(nombre, valor);
      else parametros.delete(nombre);
    });
  }

  // Marca o desmarca un valor de un filtro que admite varios (casillas)
  function alternarValor(nombre: string, valor: string) {
    cambiarParametros((parametros) => {
      const valores = parametros.getAll(nombre);
      parametros.delete(nombre);
      const nuevos = valores.includes(valor)
        ? valores.filter((actual) => actual !== valor)
        : [...valores, valor];
      nuevos.forEach((actual) => parametros.append(nombre, actual));
    });
  }

  function aplicarPrecio(minimo: number, maximo: number) {
    cambiarParametros((parametros) => {
      parametros.set("precioMin", String(minimo));
      parametros.set("precioMax", String(maximo));
    });
  }

  function irAPagina(numero: number) {
    setSearchParams((actuales) => {
      const siguientes = new URLSearchParams(actuales);
      if (numero > 1) siguientes.set("pagina", String(numero));
      else siguientes.delete("pagina");
      return siguientes;
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const opcionesActuales = grupoSeleccionado
    ? resultadoGrupo.datos?.opciones
    : opciones.datos;
  const paginaActual = grupoSeleccionado ? resultadoGrupo.datos?.pagina : resultados.datos;
  const errorActual = grupoSeleccionado ? resultadoGrupo.error : resultados.error;
  const cargandoActual = grupoSeleccionado ? resultadoGrupo.cargando : resultados.cargando;
  const reintentarActual = grupoSeleccionado ? resultadoGrupo.reintentar : resultados.reintentar;
  const subgenerosDisponibles = opcionesActuales?.subgeneros ?? [];
  const grupoDeGeneroSeleccionado = genero ? grupoDeGenero(genero) : undefined;
  // Como en el diseño: "Inicio / Ficción / Terror" con un género elegido y
  // "Inicio / Catálogo" sin él
  const ruta: ElementoRuta[] = grupoSeleccionado
    ? [
        { texto: "Inicio", ruta: "/" },
        { texto: "Catálogo", ruta: "/catalogo" },
        { texto: grupoSeleccionado.titulo, ruta: rutaDeGrupo(grupoSeleccionado.titulo) },
      ]
    : genero
    ? [
        { texto: "Inicio", ruta: "/" },
        ...(grupoDeGeneroSeleccionado
          && grupoDeGeneroSeleccionado !== genero
          ? [{ texto: grupoDeGeneroSeleccionado, ruta: rutaDeGrupo(grupoDeGeneroSeleccionado) }]
          : []),
        {
          texto: genero,
          ruta:
            grupoDeGeneroSeleccionado === genero
              ? rutaDeGrupo(grupoDeGeneroSeleccionado)
              : rutaDeGenero(genero),
        },
      ]
    : [
        { texto: "Inicio", ruta: "/" },
        { texto: "Catálogo", ruta: "/catalogo" },
      ];
  const titulo =
    grupoSeleccionado?.titulo ?? (genero || (consulta ? `Resultados para "${consulta}"` : "Catálogo"));
  useTituloPagina(titulo);

  const libros = paginaActual?.libros ?? [];
  const total = paginaActual?.total ?? 0;
  const totalPaginas = paginaActual?.totalPaginas ?? 0;

  const casillas = (nombre: string, opcionesFiltro: string[], marcadas: string[]) => (
    <ul className="filtro-casillas">
      {opcionesFiltro.map((opcion) => (
        <li key={opcion}>
          <label>
            <input
              type="checkbox"
              checked={marcadas.includes(opcion)}
              onChange={() => alternarValor(nombre, opcion)}
            />
            {opcion}
          </label>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <main className="catalogo">
        <RutaNavegacion className="catalogo-ruta" elementos={ruta} />

        <h1 className="catalogo-titulo-pagina">{titulo}</h1>

        <div className="catalogo-cuerpo">
          <aside className="catalogo-filtros" aria-label="Filtros">
            <p className="catalogo-filtros-titulo">Filtrar:</p>

            {subgenerosDisponibles.length > 0 && (
              <Desplegable className="filtro-desplegable" titulo="Subgénero" abiertoInicial>
                {casillas("subgenero", subgenerosDisponibles, subgeneros)}
              </Desplegable>
            )}

            <Desplegable className="filtro-desplegable" titulo="Precio" abiertoInicial>
              {opcionesActuales ? (
                <FiltroPrecio
                  key={`${JSON.stringify(ambito)}|${grupoSeleccionado?.titulo ?? ""}|${opcionesActuales.precios.length}`}
                  precios={opcionesActuales.precios}
                  minimoAplicado={precioMin}
                  maximoAplicado={precioMax}
                  onAceptar={aplicarPrecio}
                />
              ) : (
                <EstadoCarga className="filtro-cargando" />
              )}
            </Desplegable>

            <Desplegable className="filtro-desplegable" titulo="Autor">
              {casillas("autor", opcionesActuales?.autores ?? [], autores)}
            </Desplegable>

            <Desplegable className="filtro-desplegable" titulo="Editorial">
              {casillas("editorial", opcionesActuales?.editoriales ?? [], editoriales)}
            </Desplegable>

          </aside>

          <section className="catalogo-resultados" aria-label="Libros del catálogo">
            <div className="catalogo-barra">
              <div className="catalogo-orden">
                <label htmlFor="catalogo-orden">Ordenar por:</label>
                <select
                  id="catalogo-orden"
                  value={filtros.orden ?? ""}
                  onChange={(evento) => actualizarParametro("orden", evento.target.value)}
                >
                  {ORDENES.map((orden) => (
                    <option key={orden.valor} value={orden.valor}>
                      {orden.texto}
                    </option>
                  ))}
                </select>
              </div>
              <span className="catalogo-cantidad" aria-live="polite">
                {total} {total === 1 ? "resultado" : "resultados"}
              </span>
            </div>

            {errorActual ? (
              <MensajeError error={errorActual} onReintentar={reintentarActual} />
            ) : (
              <>
                <div className="catalogo-productos" aria-busy={cargandoActual}>
                  {libros.map((libro) => (
                    <TarjetaProducto key={libro.id} {...propsDeTarjeta(libro)} />
                  ))}
                </div>
                {cargandoActual && <EstadoCarga texto="Cargando libros..." />}
                {!cargandoActual && libros.length === 0 && (
                  <p className="catalogo-vacio" role="status">
                    {busquedaCorta
                      ? `Escribe al menos ${LARGO_MINIMO_BUSQUEDA} caracteres para buscar.`
                      : grupoSeleccionado && !consulta
                        ? "Aún no hay libros en esta categoría."
                        : genero && !consulta
                        ? "Aún no hay libros en este género."
                        : "No encontramos libros con esos criterios."}
                  </p>
                )}
              </>
            )}

            {totalPaginas > 1 && !errorActual && (
              <nav className="catalogo-paginacion" aria-label="Paginación">
                <button
                  type="button"
                  aria-label="Página anterior"
                  disabled={pagina <= 1}
                  onClick={() => irAPagina(pagina - 1)}
                >
                  <Icono nombre="anterior" />
                </button>
                {paginasVisibles(pagina, totalPaginas).map((numero, indice) =>
                  numero === "…" ? (
                    <span key={`salto-${indice}`} aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <button
                      key={numero}
                      type="button"
                      className="catalogo-pagina"
                      aria-label={`Página ${numero}`}
                      aria-current={numero === pagina ? "page" : undefined}
                      onClick={() => irAPagina(numero)}
                    >
                      {numero}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  aria-label="Página siguiente"
                  disabled={pagina >= totalPaginas}
                  onClick={() => irAPagina(pagina + 1)}
                >
                  <Icono nombre="siguiente" />
                </button>
              </nav>
            )}
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}

export default Catalogo;
