# Congés professionnels

Sus días de vacaciones registrados en **Lucca**, **PayFit** o **Factorial** llegan a Gladys: la alarma no suena durante las vacaciones, la calefacción pasa a «hay alguien en casa» los días libres y vuelve al horario laboral la víspera de la vuelta. Sin software de RR. HH., una **lista manual** hace lo mismo, totalmente en local.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Congés professionnels** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración.

1. **Software de RR. HH.**: Lucca, PayFit, Factorial o la lista manual.
2. **Identificadores de empleados**: se crea un dispositivo Gladys para cada uno. Sepárelos con comas y añada un nombre si quiere: `416, 512:Alice`. No hace falta con la lista manual.
3. El acceso al software elegido:
   - **Lucca**: la dirección (`miempresa.ilucca.net`) y una clave de API creada por un administrador con permiso para leer las ausencias. El identificador de un empleado es el número que aparece en la dirección de su perfil.
   - **PayFit**: el identificador de la empresa y una clave de API con permiso para leer las ausencias. El identificador de un empleado es su identificador de colaborador.
   - **Factorial**: una clave de API. El identificador de un empleado es el número que aparece en la dirección de su perfil.
   - **Lista manual**: días separados por comas, por ejemplo `2026-12-21..2027-01-02, 2027-03-03 am, 2027-03-04 pm`.
4. **Horario laboral**: los días laborables (de lunes a viernes por defecto, desmarque el miércoles para una jornada parcial), los festivos (Francia, Alsacia-Mosela, Alemania, España o ninguno), la zona horaria y la hora del aviso de la tarde (18 h por defecto).
5. Guarde y haga clic en **Probar la conexión**: el número de periodos de vacaciones encontrados aparece bajo el botón.

Las vacaciones pendientes de aprobación se ignoran, salvo si marca **Contar las vacaciones pendientes de aprobación**. El software de RR. HH. se lee cada hora (ajustable, mínimo 15 minutos).

Las claves de API se quedan en su Gladys y solo se envían al servicio elegido. Para Lucca solo se acepta una dirección `ilucca.net` (o `ilucca.ch`).

## Uso

Añada el dispositivo desde la pestaña **Descubrimiento**. Cada empleado tiene:

| Función                            | Valor                                                              |
| ---------------------------------- | ------------------------------------------------------------------ |
| De vacaciones hoy / mañana         | 1 con al menos medio día de vacaciones                             |
| Día laborable hoy / mañana         | 1 en un día laborable, no festivo y sin vacaciones todo el día     |
| Días hasta las próximas vacaciones | 0 durante unas vacaciones, -1 si no hay ninguna prevista en el año |
| Próximas vacaciones                | texto: primer día → último día · tipo de ausencia                  |

Los días de vacaciones separados solo por un fin de semana o un festivo forman un único periodo. Medio día de vacaciones sigue contando como día laborable: compruebe la parte del día con la acción «Comprobar un día».

## Escenas y paneles

**Disparadores** (filtrables por empleado):

- **Vacaciones añadidas**: unas nuevas vacaciones aparecen en el software de RR. HH. Variables: primer y último día, número de días, tipo, estado.
- **Vacaciones mañana**: la víspera del primer día de vacaciones, a la hora del aviso de la tarde. Ideal para apagar la alarma y bajar la calefacción. Variables: fechas, número de días, tipo, parte del primer día (`full`, `morning`, `afternoon`) y fecha de vuelta.
- **Vuelta al trabajo mañana**: la víspera del primer día laborable tras unas vacaciones, a la hora del aviso de la tarde. Ideal para volver a activar la alarma y programar el precalentamiento. Variables: fecha de vuelta, fechas de las vacaciones, número de días.

Cada disparador se emite una sola vez, incluso tras un reinicio.

**Acciones**:

- **Actualizar las vacaciones**: lee ahora el software de RR. HH. y devuelve el estado de hoy y de mañana, el inicio de las próximas vacaciones y los días que faltan.
- **Comprobar un día**: para hoy + N días, indica si el día es laborable, de vacaciones (y qué parte) o festivo.

Ejemplo de escena de despertador: cada día a las 6:30, condición «Hoy laborable = 1», y luego encender la luz del dormitorio.

**Widget del panel «Resumen de vacaciones»**: días hasta las próximas vacaciones (en directo), estado de hoy y de mañana, las próximas vacaciones y un botón **Actualizar**. Elija el empleado en los ajustes del widget.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/issues).
