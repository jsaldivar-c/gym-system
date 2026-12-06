// Servicio de clientes: reglas de negocio de las specs 0004 y 0006. No sabe nada de Express ni de Prisma.
import type { AuthContext } from "../auth/roles.js";
import { ConflictError, NotFoundError } from "../errors.js";
import { pareceTelefono } from "../lib/telefono.js";
import { esUuid } from "../lib/validation.js";
import type { Busqueda, CamposCliente, Cliente, ClienteConEstado, ClienteRepository } from "../repositories/cliente.repository.js";
import type { ActualizarClienteInput, CrearClienteInput, ListarClientesQuery } from "../schemas/cliente.schema.js";

export interface PaginaDeClientes {
  clientes: ClienteConEstado[];
  pagina: number;
  porPagina: number;
  total: number;
}

export interface ClienteService {
  listar(auth: AuthContext, query: ListarClientesQuery): Promise<PaginaDeClientes>;
  /** La ficha: el cliente con su estado (spec 0006). */
  obtener(auth: AuthContext, id: string): Promise<ClienteConEstado>;
  crear(auth: AuthContext, datos: CrearClienteInput): Promise<Cliente>;
  actualizar(auth: AuthContext, id: string, datos: ActualizarClienteInput): Promise<Cliente>;
}

/** El 409 lleva el id del cliente existente, para que recepción abra su ficha en vez de duplicarlo. */
const telefonoOcupado = (telefono: string, clienteId: string) =>
  new ConflictError(`Ya existe un cliente con el teléfono ${telefono}`, { clienteId });

/** Hasta 6 dígitos puede ser un número de cliente (#999999 alcanza para cualquier gimnasio). */
const NUMERO_CLIENTE = /^\d{1,6}$/;
const CON_GATO = /^#\s*(\d{1,6})$/;

/**
 * "#42" → solo el cliente #42; "42" → el cliente #42 primero y teléfonos con 42 (spec 0023);
 * "5512…" → en el teléfono; "ana lop" → cada palabra en el nombre.
 */
export function interpretarBusqueda(buscar: string | undefined): Busqueda | undefined {
  if (!buscar) return undefined;
  const conGato = CON_GATO.exec(buscar);
  if (conGato) return { numero: Number(conGato[1]) };
  if (NUMERO_CLIENTE.test(buscar)) return { telefono: buscar, numero: Number(buscar) };
  if (pareceTelefono(buscar)) return { telefono: buscar.replace(/\D/g, "") };
  return { palabras: buscar.split(/\s+/) };
}

/** Del contrato (contacto de emergencia anidado) a las columnas planas. Solo incluye lo que vino. */
function aCampos(datos: ActualizarClienteInput): Partial<CamposCliente> {
  const { contactoEmergencia, ...resto } = datos;
  if (contactoEmergencia === undefined) return resto;
  // El contacto se reemplaza completo: lo que no venga dentro queda vacío.
  return {
    ...resto,
    contactoEmergenciaNombre: contactoEmergencia?.nombre ?? null,
    contactoEmergenciaTelefono: contactoEmergencia?.telefono ?? null,
    contactoEmergenciaParentesco: contactoEmergencia?.parentesco ?? null,
  };
}

export function createClienteService(repo: ClienteRepository): ClienteService {
  /** Para editar: el cliente sin estado (no hace falta consultar la vista). */
  async function buscar(auth: AuthContext, id: string): Promise<Cliente> {
    // Un id que no es UUID no puede existir: 404 sin consultar la BD.
    const cliente = esUuid(id) ? await repo.buscarPorId(auth.gimnasioId, id) : null;
    if (!cliente) throw new NotFoundError("Cliente");
    return cliente;
  }

  return {
    async listar(auth, { buscar, estado, pagina, porPagina }) {
      const { clientes, total } = await repo.listar(auth.gimnasioId, { busqueda: interpretarBusqueda(buscar), estado, pagina, porPagina });
      return { clientes, pagina, porPagina, total };
    },

    async obtener(auth, id) {
      const cliente = esUuid(id) ? await repo.buscarConEstado(auth.gimnasioId, id) : null;
      if (!cliente) throw new NotFoundError("Cliente");
      return cliente;
    },

    async crear(auth, datos) {
      // Todos los campos, con null en los opcionales que no vinieron.
      const { contactoEmergencia, email, fechaNacimiento, notas, ...obligatorios } = datos;
      const campos: CamposCliente = {
        ...obligatorios,
        email: email ?? null,
        fechaNacimiento: fechaNacimiento ?? null,
        contactoEmergenciaNombre: contactoEmergencia?.nombre ?? null,
        contactoEmergenciaTelefono: contactoEmergencia?.telefono ?? null,
        contactoEmergenciaParentesco: contactoEmergencia?.parentesco ?? null,
        notas: notas ?? null,
      };

      // Comprobación amable (mensaje claro + id). El UNIQUE de la BD es la última barrera.
      const existente = await repo.buscarIdPorTelefono(auth.gimnasioId, campos.telefono);
      if (existente) throw telefonoOcupado(campos.telefono, existente);

      return repo.crear(auth.gimnasioId, campos, auth.userId);
    },

    async actualizar(auth, id, datos) {
      const actual = await buscar(auth, id);

      // Solo los campos que de verdad cambian (ya normalizados): eso se guarda en la bitácora.
      const cambios = aCampos(datos);
      const antes: Partial<CamposCliente> = {};
      const despues: Partial<CamposCliente> = {};
      for (const campo of Object.keys(cambios) as (keyof CamposCliente)[]) {
        if (cambios[campo] !== actual[campo]) {
          Object.assign(antes, { [campo]: actual[campo] });
          Object.assign(despues, { [campo]: cambios[campo] });
        }
      }

      if (Object.keys(despues).length === 0) return actual; // nada que cambiar, nada que auditar

      if (despues.telefono) {
        const existente = await repo.buscarIdPorTelefono(auth.gimnasioId, despues.telefono, id);
        if (existente) throw telefonoOcupado(despues.telefono, existente);
      }

      const cliente = await repo.actualizar(auth.gimnasioId, id, { actorId: auth.userId, antes, despues });
      if (!cliente) throw new NotFoundError("Cliente"); // lo bloquearon o movieron entre la lectura y la escritura
      return cliente;
    },
  };
}
