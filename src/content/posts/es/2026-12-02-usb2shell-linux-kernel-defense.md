---
{
  "title": "USB2Shell (CVE-2026-98232) — Una vulnerabilidad del kernel de Linux al detectar USB antes del inicio de sesión",
  "description": "Conozca el riesgo durante la detección de dispositivos USB, consulte las versiones corregidas en Debian y Ubuntu y verifique el kernel de Linux en ejecución antes y después del parche.",
  "language": "es",
  "translationKey": "2026-12-02-usb2shell-linux-kernel-defense",
  "routeSlug": "2026-12-02-usb2shell-linux-kernel-defense",
  "kind": "post",
  "publishedAt": "2026-12-02T09:55:46+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "linux",
    "usb",
    "usb2shell",
    "security"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Consulta del registro oficial de CVE, los avisos de las distribuciones y la documentación sobre políticas de dispositivos USB.",
  "reviewSources": [
    "https://www.cve.org/CVERecord?id=CVE-2026-98232",
    "https://cveawg.mitre.org/api/cve/CVE-2026-98232",
    "https://security-tracker.debian.org/tracker/CVE-2026-98232",
    "https://ubuntu.com/security/CVE-2026-98232",
    "https://access.redhat.com/security/cve/cve-2026-98232",
    "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening"
  ]
}
---

Un kernel de Linux sin parche puede sufrir corrupción de memoria al detectar un dispositivo de almacenamiento USB porque no valida debidamente la longitud de una respuesta del dispositivo. En determinadas condiciones, el fallo podría permitir la ejecución de código con privilegios de administrador. Revise primero los quioscos, las pasarelas instaladas sobre el terreno y los equipos portátiles cuyos puertos USB sean accesibles a otras personas. [Registro oficial de CVE](https://www.cve.org/CVERecord?id=CVE-2026-98232)

## El kernel puede detectar dispositivos USB con la pantalla bloqueada

El bloqueo de pantalla protege la sesión de usuario. La configuración de montaje automático determina si se monta el sistema de archivos de un dispositivo ya detectado. La detección por parte del kernel ocurre antes, de modo que el fallo puede tener efectos sin iniciar sesión ni montar el sistema de archivos.

La autoridad de numeración de CVE del proyecto Linux (CNA) publicó la CVE el **6 de octubre de 2026**. La disponibilidad del parche depende de la versión de la distribución y del paquete. La puntuación base **8,4** en CVSS 3.1 corresponde a la evaluación de Red Hat. Determinar si un equipo ejecuta un paquete afectado y comprobar si se ha visto comprometido son tareas que requieren pruebas distintas. [Datos de publicación de la CVE](https://cveawg.mitre.org/api/cve/CVE-2026-98232) · [Evaluación de Red Hat](https://access.redhat.com/security/cve/cve-2026-98232)

## Contraste el kernel en ejecución con el aviso de la distribución

![Flujo de comprobación. Identifique la distribución y el kernel en ejecución y consulte el aviso. Si hace falta una corrección, aplique el parche, reinicie y verifique el kernel y las funciones esenciales del equipo.](/assets/img/architecture/usb2shell-kernel-check-es.svg)

Ejecute estos comandos de solo lectura en una terminal del equipo Linux que esté revisando. No requieren privilegios de administrador. La salida esperada incluye datos de la distribución, normalmente `ID` y `VERSION_ID`, seguidos de la cadena de versión del kernel en ejecución.

```sh
cat /etc/os-release
uname -r
```

Identifique el paquete del proveedor del que procede el kernel activo y consulte el aviso para esa versión de la distribución y esa rama del paquete. Las distribuciones incorporan correcciones a ramas anteriores del kernel mediante backports. Comparar solo los números de versión del kernel no permite determinar si está afectado. La tabla indica las **primeras versiones corregidas**. Por ejemplo, al consultar el repositorio de seguridad de Debian 13 figuraba la versión posterior `6.12.118-1`, mientras que la primera corregida es `6.12.113-1`. [Debian Security Tracker](https://security-tracker.debian.org/tracker/CVE-2026-98232) · [Aviso de seguridad de Ubuntu](https://ubuntu.com/security/CVE-2026-98232)

| Distribución | Paquete fuente | Primera versión corregida o estado |
| --- | --- | --- |
| Debian 12 | `linux` | Sin impacto. El paquete por defecto carece del código vulnerable. |
| Debian 12 | `linux-6.12` | `6.12.113-1~deb12u1` |
| Debian 13 | `linux` | `6.12.113-1` |
| Ubuntu 22.04 LTS | `linux-hwe-6.8` | `6.8.0-149.149~22.04.1` |

## Verifique el equipo después de aplicar el parche

En los equipos afectados, aplique el parche del kernel que ofrece el proveedor y reinicie durante una ventana de mantenimiento. Vuelva a ejecutar los mismos comandos después del reinicio y confirme que el kernel activo corresponde a la compilación del paquete corregido. Compruebe que las funciones esenciales y los periféricos necesarios siguen funcionando.

Si se retrasa la aplicación del parche, limite el acceso físico a los puertos USB expuestos. También puede aplicar una política de autorización de dispositivos USB que su organización haya validado con los periféricos y las funciones que necesita. Estas medidas reducen temporalmente la exposición. [Guía de Red Hat para protegerse frente a dispositivos USB](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening)
