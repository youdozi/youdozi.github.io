---
{
  "title": "Primeros pasos con Spring AI — Obtén tu primera respuesta de un modelo con ChatClient",
  "description": "Envía una pregunta a un modelo desde una aplicación de consola de Spring Boot con Spring AI ChatClient e imprime la respuesta en la terminal.",
  "language": "es",
  "translationKey": "2026-12-06-spring-ai-chatclient",
  "routeSlug": "2026-12-06-spring-ai-chatclient",
  "kind": "post",
  "publishedAt": "2026-12-06T09:22:17+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "openai"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "Se consultó la documentación oficial y se verificó el ejemplo con Java 21.0.1, Maven 3.9.5 y un servidor simulado local compatible con OpenAI.",
  "reviewSources": [
    "https://docs.spring.io/spring-ai/reference/api/chatclient.html",
    "https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/",
    "https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html",
    "https://developers.openai.com/api/docs/models/gpt-5-mini",
    "https://developers.openai.com/api/docs/quickstart",
    "https://developers.openai.com/api/docs/guides/error-codes"
  ]
}
---

Al iniciar la aplicación de Spring Boot, envía una pregunta a un modelo e imprime la respuesta en la terminal. El `ChatClient` de Spring AI permite componer mensajes en Java y extraer de la respuesta el texto que necesitas. El ejercicio parte de una aplicación de consola que funciona sin servidor web ni base de datos. [Documentación de ChatClient en Spring AI](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. Usa versiones compatibles de Spring Boot y Spring AI

El ejemplo usa **Java 21, Spring Boot 4.2.0, Spring AI 2.1.0 y Maven**. Spring AI 2.1 se basa en Spring Boot 4.2. El `spring-ai-bom` gestiona las versiones de las bibliotecas de Spring AI, así que el starter de OpenAI no necesita una versión propia. [Anuncio de Spring AI 2.1.0](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [Documentación del starter de OpenAI](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

Crea un archivo `pom.xml` en un directorio vacío.

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
    </parent>
    <groupId>example</groupId>
    <artifactId>spring-ai-hello</artifactId>
    <version>0.0.1-SNAPSHOT</version>

    <properties>
        <java.version>21</java.version>
    </properties>

    <dependencyManagement>
        <dependencies>
            <dependency>
                <groupId>org.springframework.ai</groupId>
                <artifactId>spring-ai-bom</artifactId>
                <version>2.1.0</version>
                <type>pom</type>
                <scope>import</scope>
            </dependency>
        </dependencies>
    </dependencyManagement>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.ai</groupId>
            <artifactId>spring-ai-starter-model-openai</artifactId>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

## 2. Configura el modelo y la clave de API

Crea `src/main/resources/application.properties`. En el archivo de configuración solo se indica el nombre de la variable de entorno. Pasa la clave real desde la terminal donde vayas a ejecutar la aplicación. El ejemplo usa `gpt-5-mini`, compatible con Chat Completions. [Configuración de OpenAI en Spring AI](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [Documentación del modelo GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

Para una llamada real necesitas una clave de API de OpenAI y un proyecto de API con acceso al modelo. El uso de la API puede generar cargos. [Guía rápida de la API de OpenAI](https://developers.openai.com/api/docs/quickstart)

## 3. Envía una pregunta con `ChatClient`

Crea `src/main/java/example/SpringAiHelloApplication.java`. Inyecta el `ChatClient.Builder` que configura automáticamente Spring Boot y llama al modelo una vez al iniciar la aplicación desde un `CommandLineRunner`. [Documentación de ChatClient en Spring AI](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![Al iniciarse, la aplicación envía una solicitud a Chat Completions con los mensajes de sistema y usuario. Si la solicitud tiene éxito, imprime el texto de la respuesta en la terminal.](/assets/img/architecture/spring-ai-chatclient-es.svg)

El diagrama muestra el recorrido de una solicitud exitosa. La tabla al final del ejercicio incluye los errores de arranque y de la API.

```java
package example;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class SpringAiHelloApplication {

    public static void main(String[] args) {
        SpringApplication.run(SpringAiHelloApplication.class, args);
    }

    @Bean
    CommandLineRunner ask(ChatClient.Builder builder) {
        ChatClient chat = builder.build();

        return args -> {
            String answer = chat.prompt()
                    .system("Responde en español con una sola frase.")
                    .user("Explica qué es la configuración automática de Spring Boot.")
                    .call()
                    .content();

            System.out.println("Respuesta del modelo: " + answer);
        };
    }
}
```

Usa `system()` para instrucciones como el formato de respuesta y `user()` para la pregunta. `call().content()` llama al modelo de forma síncrona y devuelve el texto de la respuesta como una cadena. El starter de OpenAI de este ejemplo convierte los mensajes en una solicitud a Chat Completions. [Métodos de llamada de ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [Configuración de OpenAI Chat](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. Ejecuta la aplicación y comprueba el resultado

Compila desde el directorio que contiene `pom.xml`. Los comandos siguientes son para Bash o Zsh. Si introduces la clave con `read -rs`, la clave queda oculta en la pantalla.

```bash
mvn -B package

printf 'Introduce tu clave de API de OpenAI: '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

Si la llamada tiene éxito, verás la respuesta después de `Respuesta del modelo:`. La redacción puede variar entre ejecuciones.

```text
Respuesta del modelo: La configuración automática de Spring Boot configura los beans que necesita la aplicación a partir de las bibliotecas del classpath y los ajustes disponibles.
```

| Síntoma | Qué comprobar |
| --- | --- |
| Error de arranque que indica que no se ha encontrado `OPENAI_API_KEY` | Comprueba que has usado el mismo comando de ejecución en la terminal donde introdujiste la clave. |
| La API devuelve `401` | Comprueba que la clave de API es válida y se emitió para tu proyecto. |
| La API devuelve `429` | Lee el mensaje de error de la respuesta para saber si alcanzaste el límite de frecuencia de solicitudes o la cuota de uso de la API. |

[Códigos de error de la API de OpenAI](https://developers.openai.com/api/docs/guides/error-codes)

**Alcance de la verificación.** Se compiló el ejemplo con Java 21.0.1 y Maven 3.9.5 y se ejecutó contra un servidor simulado local compatible con OpenAI. La aplicación envió el nombre del modelo y los mensajes `system` y `user` a `/v1/chat/completions`, imprimió la respuesta simulada en la terminal y terminó con normalidad. La frase anterior ilustra el formato de salida. No se llamó a la API real de OpenAI.
