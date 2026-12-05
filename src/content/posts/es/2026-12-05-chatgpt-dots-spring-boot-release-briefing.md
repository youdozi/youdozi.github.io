---
{
  "title": "Qué es ChatGPT Dots y cómo programar un informe de versiones de Spring Boot",
  "description": "Programa una revisión de las publicaciones oficiales de Spring Boot y comprueba tanto el punto de partida como las fuentes de cada informe.",
  "language": "es",
  "translationKey": "2026-12-05-chatgpt-dots-spring-boot-release-briefing",
  "routeSlug": "2026-12-05-chatgpt-dots-spring-boot-release-briefing",
  "kind": "post",
  "publishedAt": "2026-12-05T14:43:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-boot"
  ],
  "reviewedAt": "2026-12-05",
  "reviewStatus": "source-audited",
  "reviewScope": "Se cotejaron los anuncios oficiales, la ayuda y la lista de publicaciones de Spring Boot el 5 de diciembre de 2026. La instrucción de ejemplo no se ejecutó de forma programada en una cuenta de Dots.",
  "reviewSources": [
    "https://help.openai.com/en/articles/20001530-getting-started-with-your-dot",
    "https://openai.com/index/introducing-dots/",
    "https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/",
    "https://chatgpt.com/dots",
    "https://github.com/spring-projects/spring-boot/releases"
  ]
}
---

Cuando sale una versión de Spring Boot, toca leer las notas de publicación y comprobar qué ha cambiado en las funciones que usa tu servicio. Si repites esta tarea con frecuencia, puedes definir de antemano la fuente y los criterios del informe para evitar pegar el enlace en ChatGPT cada vez. **ChatGPT Dots es un asistente de IA que se ocupa de tareas periódicas en segundo plano y lleva a la conversación los resultados y las decisiones pendientes.** [Guía de Dots de OpenAI](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

OpenAI presentó Dots el 29 de septiembre de 2026 y amplió su disponibilidad a ChatGPT Plus en todo el mundo el 2 de diciembre. El anuncio de ampliación incluye Plus, Pro, Business Standard y Business Premium e indica que Dots está activado de forma predeterminada en Enterprise. El acceso efectivo depende de la región y los requisitos de la cuenta. En las cuentas de trabajo también se aplica la configuración del espacio de trabajo. [Presentación inicial](https://openai.com/index/introducing-dots/) · [Ampliación a Plus](https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/) · [Requisitos de acceso por cuenta](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

## ¿Qué tareas puedes delegar en Dots?

Un dot usa su propio ordenador y navegador en la nube y puede acceder a las aplicaciones que conectes. Puede seguir trabajando entre conversaciones o repetir comprobaciones a la hora programada. En **Activity** puedes ver el progreso de cada tarea y las decisiones que requieren tu intervención. Ahí también puedes pausar o reanudar las tareas programadas. El acceso al ordenador local está desactivado de forma predeterminada. [Guía de Dots de OpenAI](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

Una tarea sencilla para empezar en un equipo de desarrollo es **consultar una fuente pública concreta y documentar los cambios con sus referencias**. Para un informe de versiones puedes empezar sin conectar el repositorio ni el entorno de producción y cotejar el resultado directamente con las notas originales.

## Ejemplo · Revisar las publicaciones de Spring Boot cada mañana laborable

Abre Dots en un navegador de escritorio, configúralo e introduce la siguiente instrucción. En el ejemplo, el proyecto ya usa la versión `4.1.3`. Sustitúyela por la de tu proyecto y ajusta las funciones que quieras seguir. [Abrir Dots](https://chatgpt.com/dots) · [Publicaciones oficiales de Spring Boot](https://github.com/spring-projects/spring-boot/releases)

![A las 9:00 los días laborables (Asia/Seoul), consulta las publicaciones oficiales de GitHub. Si la consulta falla, informa del fallo. En la primera consulta exitosa, guarda una referencia e indica la versión estable actual. Después, informa de las nuevas versiones estables con sus fuentes o indica que no hay novedades.](/assets/img/architecture/chatgpt-dots-release-briefing-es.svg)

La instrucción pide guardar una referencia la primera vez que la consulta tenga éxito. Las comprobaciones siguientes buscan las versiones estables publicadas desde la última consulta exitosa.

```text
Los días laborables a las 9:00 (Asia/Seoul), consulta la página oficial
de GitHub Releases de Spring Boot. Usa únicamente esta fuente:
https://github.com/spring-projects/spring-boot/releases

Nuestro proyecto usa Spring Boot 4.1.3.
Distingue los nuevos parches de la serie 4.1 de las nuevas versiones
estables de series superiores. Excluye los hitos, las versiones candidatas
(RC) y las compilaciones snapshot.

Para cada versión publicada desde la última consulta exitosa, indica su
número, la fecha de publicación y el enlace a la publicación oficial.
Resume brevemente los cambios relacionados con Spring MVC, Actuator o
la configuración de la conexión a PostgreSQL y cita las notas de publicación.
Si faltan datos para saber si afectan al proyecto, indica «Impacto sin confirmar».

En la primera ejecución, registra la referencia de comparación e informa
solo de la versión estable actual. Después, distingue entre «No hay
versiones nuevas» y «No se pudo consultar la fuente». Deja los resultados
solo en esta conversación y no modifiques código, dependencias, issues ni PR.
```

Cuando llegue el primer informe, comprueba **los días y la zona horaria guardados en Activity**. Si aparece una versión nueva, abre el enlace para comprobar la etiqueta, la fecha y las referencias del resumen en las notas de publicación. Por ejemplo, aunque MVC incluya una corrección, aún debes comprobar si tu servicio usa la opción afectada. Una vez localizados los cambios que merecen revisión, decide si actualizas según la configuración de dependencias y los resultados de las pruebas de tu proyecto. [Gestionar las tareas programadas](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot) · [Publicaciones oficiales de Spring Boot](https://github.com/spring-projects/spring-boot/releases)

## Ajusta los permisos al alcance de la instrucción

Cuando conectas una aplicación, el dot puede consultar su información sin que se lo pidas de nuevo y utilizarla en tareas posteriores. OpenAI explica que, para la *proactive research* que realiza en segundo plano, usa herramientas de solo lectura. Para las tareas que le encargues por separado, revisa los permisos de la aplicación conectada y las reglas que determinan qué puede hacer. OpenAI presentó estas reglas como **Custom Rules**. Su ayuda actual explica cómo definir en **Custom Instructions** qué puede hacer el dot por su cuenta y cuándo necesita aprobación. Si una tarea implica enviar mensajes al exterior o modificar datos, decide qué acciones autorizas y cuáles deben pasar por aprobación. Puedes limitar un informe de versiones públicas a una tarea sin aplicaciones ni equipos locales conectados. [Permisos y reglas de aprobación de Dots](https://openai.com/index/introducing-dots/) · [Gestionar aplicaciones y aprobaciones](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

*Se cotejaron los anuncios oficiales y la ayuda de OpenAI al 5 de diciembre de 2026. La instrucción es un ejemplo práctico. Su ejecución programada no se verificó en una cuenta de Dots.*

Lectura relacionada · [Consultar las actualizaciones de seguridad de Spring Boot](/es/posts/2026-12-03-spring-boot-cve-guide/)
