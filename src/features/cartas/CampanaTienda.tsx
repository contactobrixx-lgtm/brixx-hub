import { useState } from "react";
import { Camera, Check, Copy, RefreshCw, Upload } from "lucide-react";
import type { Carta, EscenaCampana, PiezaCarta } from "../../types/db";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Field";
import { errorLegible } from "../../lib/format";
import { campanaEnCamino, urlCartas } from "./useCartas";

/**
 * Bloque "Fotos de campaña" de una tienda: una foto editorial (una persona usando los productos en un paisaje) para la
 * portada y las primeras 2 categorías, en dos formatos (compu y celular). La hace la IA (Claude escribe la escena) o
 * la sube el socio (por ejemplo, hecha con ChatGPT con el pedido que se copia acá).
 * Van en la portada y en los bloques a todo el ancho de la tienda pública.
 */
export function CampanaTienda({
  carta,
  hayFotos,
  onPedir,
  onSubir,
}: {
  carta: Carta;
  hayFotos: boolean;
  onPedir: (clave?: string, pedido?: string) => Promise<void>;
  onSubir: (
    clave: string,
    formato: "ancha" | "alta",
    archivo: File,
  ) => Promise<void>;
}) {
  const [pedido, setPedido] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // La portada y las primeras 2 categorías siempre están (aunque todavía no tengan foto), más las que ya se hicieron
  const claves = [
    "portada",
    ...[...new Set(carta.platos.map((p) => p.categoria))].slice(0, 2),
  ];
  const escenas: EscenaCampana[] = [
    ...claves.map(
      (k) =>
        carta.campana.find((e) => e.clave === k) ?? {
          clave: k,
          indicacion: "",
        },
    ),
    ...carta.campana.filter((e) => !claves.includes(e.clave)),
  ];
  const hechas = carta.campana.some((e) => e.ancha?.path || e.alta?.path);
  const trabajando = carta.campana.some(campanaEnCamino);

  const subir = async (
    clave: string,
    formato: "ancha" | "alta",
    archivo: File,
  ) => {
    setOcupado(`${clave}-${formato}`);
    setError(null);
    try {
      await onSubir(clave, formato, archivo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir.");
    } finally {
      setOcupado(null);
    }
  };

  const pedir = async (clave?: string) => {
    setOcupado(clave ?? "todas");
    setError(null);
    try {
      await onPedir(clave, pedido.trim() || undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo.");
    } finally {
      setOcupado(null);
    }
  };

  return (
    <section className="mb-5 rounded-2xl border border-borde bg-superficie p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Fotos de campaña</h2>
          <p className="mt-0.5 max-w-[60ch] text-sm text-tenue">
            Una persona usando los productos en un paisaje, para la portada y
            los bloques de las primeras categorías, en dos formatos: ancha para
            la compu y alta para el celular. Las hace la IA o las subís vos:
            “Copiar pedido” te da el texto para ChatGPT (adjuntale la foto del
            producto).
          </p>
        </div>
        {hayFotos && (
          <Button
            size="sm"
            disabled={!!ocupado || trabajando || !carta.platos.length}
            onClick={() => pedir()}
          >
            <Camera className="size-4" />{" "}
            {hechas ? "Rehacer todas con IA" : "Hacerlas con IA"}
          </Button>
        )}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <Input
          value={pedido}
          onChange={(e) => setPedido(e.target.value)}
          placeholder="Opcional: el lugar o el estilo (cerros de Tafí al amanecer, ciudad de noche, playa…)"
          aria-label="Cómo querés las fotos de campaña"
        />
      </div>
      {error && (
        <p className="mt-2 text-sm text-peligro">{errorLegible(error)}</p>
      )}

      {carta.platos.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {escenas.map((e) => (
            <Escena
              key={e.clave}
              e={e}
              pedidoChatGPT={pedidoChatGPT(carta, e.clave, pedido.trim())}
              puedeIA={hayFotos}
              ocupado={!!ocupado || campanaEnCamino(e)}
              subiendo={
                ocupado?.startsWith(`${e.clave}-`)
                  ? ocupado.endsWith("-ancha")
                    ? "ancha"
                    : "alta"
                  : null
              }
              onRehacer={() => pedir(e.clave)}
              onSubir={(formato, archivo) => subir(e.clave, formato, archivo)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/** El texto para pedirle la foto a ChatGPT (con la foto del producto adjunta) */
function pedidoChatGPT(carta: Carta, clave: string, extra: string) {
  const productos = carta.platos
    .filter((p) => clave === "portada" || p.categoria === clave)
    .slice(0, 2)
    .map((p) => p.nombre);
  const marca = carta.titulo || carta.nombre;
  const lugar =
    extra || "un paisaje abierto de montaña al amanecer, con neblina";
  return [
    `Foto de campaña editorial para ${marca}, una marca deportiva premium${clave === "portada" ? "" : ` (sección ${clave})`}.`,
    `Una persona usando ${productos.length ? productos.join(" y ") : "el producto"} en ${lugar}. Que use exactamente la prenda o el producto de la foto que te adjunto, sin logos ni texto en ningún lado.`,
    "La persona va chica en el cuadro, con mucho paisaje alrededor. Luz natural, grano de película, colores apagados, estilo documental, que parezca una foto real.",
    "Hacé dos versiones:",
    "1) Horizontal (16:9), con la persona en el tercio derecho y espacio libre a la izquierda para un título.",
    "2) Vertical (9:16), con la persona en la mitad de arriba y paisaje libre abajo para el texto.",
  ].join("\n");
}

function Escena({
  e,
  pedidoChatGPT,
  puedeIA,
  ocupado,
  subiendo,
  onRehacer,
  onSubir,
}: {
  e: EscenaCampana;
  pedidoChatGPT: string;
  puedeIA: boolean;
  ocupado: boolean;
  subiendo: "ancha" | "alta" | null;
  onRehacer: () => void;
  onSubir: (formato: "ancha" | "alta", archivo: File) => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const errores = [e.ancha?.error, e.alta?.error].filter(
    (x): x is string => !!x,
  );
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(pedidoChatGPT);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      window.prompt("Copiá el pedido:", pedidoChatGPT);
    }
  };
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-xl border border-borde bg-elevada p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">
          {e.clave === "portada" ? "Portada" : e.clave}
        </h3>
        {puedeIA && (
          <Button
            size="sm"
            variant="fantasma"
            disabled={ocupado}
            onClick={onRehacer}
            title="Hacer esta escena con IA"
          >
            <RefreshCw className="size-4" /> IA
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Foto
          pieza={e.ancha}
          clase="aspect-video"
          texto="Compu"
          subiendo={subiendo === "ancha"}
        />
        <Foto
          pieza={e.alta}
          clase="aspect-[9/16] w-[68px]"
          texto="Celular"
          subiendo={subiendo === "alta"}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="secundario"
          onClick={copiar}
          title="Copia el texto para pedirle la foto a ChatGPT"
        >
          {copiado ? <Check className="size-4" /> : <Copy className="size-4" />}{" "}
          {copiado ? "Copiado" : "Copiar pedido"}
        </Button>
        <Subir
          texto="Subir compu"
          disabled={ocupado}
          onArchivo={(f) => onSubir("ancha", f)}
        />
        <Subir
          texto="Subir celular"
          disabled={ocupado}
          onArchivo={(f) => onSubir("alta", f)}
        />
      </div>
      {errores.length > 0 && (
        <p className="text-xs text-peligro">{errorLegible(errores[0])}</p>
      )}
    </article>
  );
}

function Subir({
  texto,
  disabled,
  onArchivo,
}: {
  texto: string;
  disabled: boolean;
  onArchivo: (f: File) => void;
}) {
  return (
    <label
      className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[11px] border border-borde-fuerte bg-superficie px-3 text-sm text-texto hover:border-tenue focus-within:ring-2 focus-within:ring-acento ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      <Upload className="size-4" /> {texto}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={disabled}
        onChange={(ev) => {
          const f = ev.target.files?.[0];
          ev.target.value = "";
          if (f) onArchivo(f);
        }}
      />
    </label>
  );
}

function Foto({
  pieza,
  clase,
  texto,
  subiendo,
}: {
  pieza: PiezaCarta | null | undefined;
  clase: string;
  texto: string;
  subiendo: boolean;
}) {
  const generando = pieza?.estado === "generando" || subiendo;
  return (
    <div
      className={`relative overflow-hidden rounded-lg bg-superficie ${clase}`}
    >
      {pieza?.path ? (
        <a href={urlCartas(pieza.path)} target="_blank" rel="noreferrer">
          <img
            src={urlCartas(pieza.path)}
            alt=""
            className={`size-full object-cover ${generando ? "opacity-40" : ""}`}
            loading="lazy"
          />
        </a>
      ) : (
        <span className="grid size-full place-items-center px-1 text-center text-[11px] text-tenue">
          {subiendo
            ? "Subiendo…"
            : generando
              ? "Haciendo…"
              : pieza?.estado === "error"
                ? "Error"
                : "Sin foto"}
        </span>
      )}
      <span className="absolute bottom-1 left-1">
        {generando ? (
          <Badge tono="acento">{texto}…</Badge>
        ) : (
          <Badge>{texto}</Badge>
        )}
      </span>
    </div>
  );
}
