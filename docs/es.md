# JDownloader

Siga y controle sus descargas de [JDownloader](https://jdownloader.org) desde Gladys, a través de My.JDownloader: velocidad, tamaño restante, lista de descargas, pausa y límite de velocidad, escenas al terminar las descargas y un widget para el panel.

## Antes de empezar

La integración accede a JDownloader a través de **My.JDownloader**, el servicio gratuito de acceso remoto de JDownloader (JDownloader no tiene una API local oficial). Funciona dondequiera que se ejecute JDownloader (PC, NAS, servidor), siempre que esté conectado a My.JDownloader.

1. Cree una cuenta gratuita en [my.jdownloader.org](https://my.jdownloader.org) y confirme su correo.
2. En JDownloader, abra **Ajustes → My.JDownloader**, introduzca el correo y la contraseña de la cuenta y compruebe que el estado indica **conectado**.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **JDownloader** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Correo** y **contraseña de My.JDownloader**: los de su cuenta. La contraseña solo sirve para derivar las claves de cifrado de la sesión (protocolo My.JDownloader): nunca se envía tal cual ni se escribe en los registros.
- **Intervalo de actualización**: frecuencia de lectura de cada JDownloader, en segundos (60 por defecto, un minuto como mínimo).

Guarde y haga clic en **Probar la conexión**: el mensaje lista los JDownloader en línea en la cuenta.

## Dispositivos

Cada JDownloader en línea en la cuenta aparece en la pestaña **Descubrimiento**; añádalo a Gladys. Un dispositivo JDownloader tiene estas funciones:

| Función                  | Descripción                                                        |
| ------------------------ | ------------------------------------------------------------------ |
| Estado                   | `running`, `paused`, `stopped`, `idle` u `offline`                 |
| Velocidad de descarga    | Velocidad actual, en MB/s                                          |
| Pendiente de descargar   | Tamaño restante de los paquetes activos sin terminar, en GB        |
| Paquetes / Enlaces       | Número de paquetes y enlaces en la lista de descargas              |
| Enlaces en el capturador | Enlaces en espera en el capturador de enlaces                      |
| Pausar descargas         | Interruptor: pausa (encendido) o reanuda (apagado) las descargas   |
| Límite de velocidad      | Interruptor: activa el límite de velocidad ajustado en JDownloader |

## Escenas y paneles

**Disparadores** (cada uno puede limitarse a un JDownloader):

- **Paquete descargado**: un paquete ha terminado de descargarse. Variables: nombre del JDownloader, nombre del paquete, tamaño (MB), carpeta de destino.
- **Todas las descargas terminadas**: ya no queda ningún paquete por descargar (por ejemplo, para apagar el ordenador).
- **JDownloader desconectado** / **JDownloader de nuevo en línea**: la instancia perdió o recuperó My.JDownloader (cerrada, ordenador apagado…).
- **Actualización de JDownloader disponible**: JDownloader encontró una actualización.

**Acciones**:

- **Controlar las descargas**: iniciar, detener, pausar o reanudar. Salida: el nuevo estado.
- **Añadir enlaces**: envía enlaces (separados por espacios, comas o saltos de línea) al capturador, con un nombre de paquete y una carpeta de destino opcionales, y los inicia si se pide. Salida: el número de enlaces enviados.
- **Buscar actualización de JDownloader**: busca una actualización y la instala si se pide (JDownloader se reinicia). Salidas: actualización disponible, reiniciado.

**Widget** — _Descargas de JDownloader_: elija un JDownloader en sus ajustes. Muestra la velocidad, el tamaño restante y el número de paquetes (en directo), la lista de descargas (paquetes en curso primero), el estado, el capturador de enlaces, el límite de velocidad, la actualización disponible y los botones Iniciar / Pausa / Reanudar / Detener.

## Límites

- Los datos pasan por los servidores de My.JDownloader: se necesita conexión a Internet en ambos lados.
- Una instancia desconectada al arrancar Gladys solo aparece en Descubrimiento cuando vuelve a estar en línea; los dispositivos ya añadidos se mantienen, con el estado `offline`.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-jdownloader/issues).
