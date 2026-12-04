---
spec: 019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots
documento_fuente: Diccionario-25_11_2026.xlsm
fecha: 2026-12-04
audiencia: Equipo lingüístico Misak y curadores editoriales
decision_asociada: D1, D3, D6 (Spec 019 R-005)
---

# Reporte de Anomalías y Consultas Lingüísticas — `Diccionario-25_11_2026.xlsm`

> [!NOTE]
> Este documento consolida todos los hallazgos editoriales, omisiones, truncamientos, comentarios encadenados y dudas taxonómicas detectados durante la auditoría de solo lectura de `Diccionario-25_11_2026.xlsm` frente al corpus vigente del Diccionario Misak (`Wamtɵrmarɵpik`).
> **Política aplicada (Decisión D1 / D6):** ninguna entrada histórica vigente se ha eliminado; los 52 sentidos truncados y las 4 omisiones puntuales se preservan íntegros en `data/lexicon/v1/lexico.yaml` y BD, y los 4 taxones pendientes de `5 TUSRMERA` se incorporan en estado `borrador` con marca editorial para validación del equipo lingüístico.

---

## 1. Prioridad Alta — Bloques truncados (52 sentidos preservados)

Al comparar `Diccionario-25_11_2026.xlsm` contra el corpus canónico vigente, 3 secciones terminan abruptamente antes de completar los sentidos previamente entregados. Todos se conservan intactos hasta confirmación expresa del equipo lingüístico.

### 1.1 Hoja `1 YA` — Subcampo `C1.S5` (*Ya kusrup* / Construcción de la vivienda): **31 sentidos ausentes**

La hoja `1 YA` finaliza en la fila `R889` (`Kɵlintarɵ`, `C1.S5.E011`), omitiendo las 31 entradas siguientes:

| Código | Lema(s) Namtrik | Glosa en castellano (vigente) |
| :--- | :--- | :--- |
| `C1.S5.E012` | `Pikɵ ñimpirɵ` | Tierra de color rojo |
| `C1.S5.E013` | `Pishiya` / `Llapiya` | Vivienda secundaria sin fogón |
| `C1.S5.E014` | `Pɵtɵtulya` | Vivienda de planta circular |
| `C1.S5.E015` | `Pulɵ ñimpirɵ` | Tierra de color blanca |
| `C1.S5.E016` | `Puya` | Casa construida con techo de paja |
| `C1.S5.E017` | `Tsutaikya` | Baño |
| `C1.S5.E018` | `Chillik punap` | Pisar el barro |
| `C1.S5.E019` | `Chillik waip` | Embutir el barro |
| `C1.S5.E020` | `Ya asr` / `Tsik kalar` | Armazón de la casa |
| `C1.S5.E021` | `Ya pala impak` | Correas del techo |
| `C1.S5.E022` | `Ya piship` | Pintar la casa |
| `C1.S5.E023` | `Ya tsikal` | Tumbado |
| `C1.S5.E024` | `Ya impak` | Clachas ya amarradas |
| `C1.S5.E025` | `Ya isu` | Contrafuerte de piedra |
| `C1.S5.E026` | `Ya kalu` | Oreja de la casa |
| `C1.S5.E027` | `Ya kap` | Ventanas circulares |
| `C1.S5.E028` | `Ya katsik` | Cimientos |
| `C1.S5.E029` | `Ya kuarik` | Poste vertical |
| `C1.S5.E030` | `Ya kusrup` | Construir una casa |
| `C1.S5.E031` | `Ya lliktsik` | Cumbrera |
| `C1.S5.E032` | `Ya mutak` | Viguetas o alfardas |
| `C1.S5.E033` | `Ya palɵ` | Explanación |
| `C1.S5.E034` | `Ya pantrik` | Pared |
| `C1.S5.E035` | `Ya piuntsik` | Vigas |
| `C1.S5.E036` | `Ya pɵrɵnnik` | Viga de amarre |
| `C1.S5.E037` | `Ya pu` | Paja para techo |
| `C1.S5.E038` | `Yaskap` | Puerta |
| `C1.S5.E039` | `Ya tarɵ tsɵpmera` / `Ya kualtsarik tsɵpmera` | Esquinas de los aleros |
| `C1.S5.E040` | `Ya tarɵ` / `Ya kualtsarik` | Aleros |
| `C1.S5.E041` | `Ya tsinsraik` | Techo |
| `C1.S5.E042` | `Tulya` | Casa-patio |

### 1.2 Hoja `1 YA` — Subcampo completo `C1.S6` (*Pek pek Misak*): **8 sentidos ausentes**

El subcampo `C1.S6` completo desapareció al final de la hoja `1 YA`:

| Código | Lema(s) Namtrik | Glosa en castellano (vigente) |
| :--- | :--- | :--- |
| `C1.S6.E001` | `Machik misak` / `Tsɵk misak` | La gente Nasa |
| `C1.S6.E002` | `Isikrik` | La gente mestiza con barba |
| `C1.S6.E003` | `Pek pek misak` | Diversidad étnica |
| `C1.S6.E004` | `Pek peka` | Expresión de advertencia |
| `C1.S6.E005` | `Pulɵ misak` / `Pulɵelɵ` | La gente mestiza |
| `C1.S6.E006` | `Chawar misak` | Persona con ojos azules |
| `C1.S6.E007` | `Chawar wam` | Inglés |
| `C1.S6.E008` | `Yalɵ Misak` / `Yalɵelɵ` | La gente negra |

### 1.3 Hoja `SALUDOS` — Microcampo `C1.S1.M21` (*Kuel Kuel Wamap Amɵnamelɵ*): **13 diálogos ausentes**

La hoja `SALUDOS` corta en `R34` (`Yu lincha wau`, `C1.S1.M21.D027`), omitiendo los 13 diálogos finales:

| Código | Lema Namtrik | Glosa / Explicación (vigente) |
| :--- | :--- | :--- |
| `C1.S1.M21.D028` | `Yu putrai` | Siéntense aquí |
| `C1.S1.M21.D029` | `Yu wau` | Siéntese aquí |
| `C1.S1.M21.D030` | `Nama ya chap lar` | "Yo ya encontré una casa" |
| `C1.S1.M21.D031` | `Nama ya umpu war` | "Yo ya estoy dentro de su casa" |
| `C1.S1.M21.D032` | `Asiantrap` | Nos vemos |
| `C1.S1.M21.D033` | `Atruku?` | ¿Llegaste? |
| `C1.S1.M21.D034` | `Au` | Interjección usada como primer recurso comunicativo |
| `C1.S1.M21.D035` | `Au chipe` | Expresión para establecer comunicación |
| `C1.S1.M21.D036` | `Au mɵrku?` | Expresión dirigida a otra persona para verificar atención |
| `C1.S1.M21.D037` | `Tap amtruiklɵ kɵn` | Bienvenidos |
| `C1.S1.M21.D038` | `Tap ka kualmake?` | ¿Amanecieron bien? |
| `C1.S1.M21.D039` | `Tap ka kualmaku?` | ¿Amaneciste bien? |
| `C1.S1.M21.D040` | `Sɵtɵ puraintrap` | Con su permiso, voy a pasar entre ustedes |

---

## 2. Prioridad Alta — 4 omisiones puntuales (preservadas) y 2 deduplicaciones confirmadas

### 2.1 Omisiones puntuales preservadas hasta confirmación (D1)

| Código | Hoja esperada | Lema(s) Namtrik | Glosa vigente | Pregunta al equipo lingüístico |
| :--- | :--- | :--- | :--- | :--- |
| `C2.S3.E014` | `2 YATUL ` | `kamɵ` | Arándano de páramo (*Vaccinium corymbosum*) | ¿Se retiró de `C2.S3` porque ahora vive como planta medicinal en `C2.S4` (`2 YATUL !R131`, *Agraz*) o debe mantenerse en ambos subcampos? |
| `C2.S4.E017` | `2 YATUL ` | `Kitsɵpura` / `kallimpura` / `lukpura` | Amañoco (*Ombrophytum subterraneum*) | ¿Fue omitido accidentalmente al reordenar `C2.S4`? Se conserva en el diccionario. |
| `C3.S1.E009` | `3 TRATUL` | `Pɵlɵm kep` | Bicharse o agusanarse | ¿Se eliminó intencionalmente o por error en `3 TRATUL`? Se conserva. |
| `C4.S5.E038` | `4 KAU USHAMERA` | `Kɵshɵmpɵtɵ kal pusrɵp` | Crin del arcoíris (granos en la piel asociados al arcoíris) | ¿Debe moverse a un subcampo de salud (`C1.S1.M19`) o permanecer en `C4.S5`? Se conserva en `C4.S5`. |

### 2.2 Deduplicaciones legítimas detectadas (consolidadas de forma segura en `R-008`)

- `C3.E009` (`Trapatrɵp`, *Quema de la roza*) consolidado en `C3.E005` (`Tra patrɵp`, *Quema controlada*).
- `C4.S6.E005` (`Tɵnkɵrɵ / Patrɵp kushi`, entrada breve) consolidado en `C4.S6.E012` (`Tɵnkɵrɵ / Patrɵp kushi`, entrada completa *Oruga quemadora, muchiro* — *Hylesia nigricans*).

---

## 3. Prioridad Alta — Comentario del equipo lingüístico y entradas con identificación taxonómica pendiente

### 3.1 Comentario encadenado en `1 YA!A174` (y desfase de espejo legado en `A165`)

| Hoja | Fila real (`threadedComment1.xml`) | Lema | Comentario textual | Observación técnica |
| :--- | :--- | :--- | :--- | :--- |
| `1 YA` | `A174` | `Ɵl-lanɵp (v.)` (*Fermentar*) | *"Explicar el uso del guion"* | El comentario moderno (`threadedComment1.xml`) apunta a **`A174` (`Ɵl-lanɵp`)**; el espejo heredado (`comments1.xml`) quedó desfasado en `A165` (`Pura kuatrɵp`). El extractor prioriza `A174` y adjunta esta nota editorial a `Ɵl-lanɵp` para que el equipo decida si se incluye una nota explicativa sobre el guion en `Ɵl-lanɵp`. |

### 3.2 Entradas de `5 TUSRMERA` con identificación taxonómica pendiente (D6)

Las 4 entradas siguientes se ingieren en estado `borrador` con `observacionEditorial: identificacion_taxonomica_pendiente`:

| Hoja | Fila(s) | Lema Namtrik | Glosa actual en Columna C | Acción requerida del equipo |
| :--- | :--- | :--- | :--- | :--- |
| `5 TUSRMERA` | `R3` | `Mitsɵ (s.)` | `Ciruelo (Identificación taxonómica pendiente)` | Confirmar género/especie botánica. |
| `5 TUSRMERA` | `R86` | `Parkuarɵ (s.)` | `Roble de páramo (Identificación taxonómica pendiente)` | Confirmar género/especie (ej. *Quercus humboldtii* u otra especie de páramo). |
| `5 TUSRMERA` | `R94` | `Tsutsik tsik (sn.)` | `Nombre en castellano: no identificado (Identificación taxonómica pendiente)` | Completar nombre común en castellano y clasificación taxonómica. |
| `5 TUSRMERA` | `R140:R141` (celda fusionada `A140:A141`, `B140:B141`) | `Takal (s.)` | `Repollo: (clasificación taxonómica pendiente). Árbol cuya madera es usada para la construcción de tambores.` | Confirmar nombre común (¿árbol llamado localmente «repollo»?) y clasificación taxonómica. |

---

## 4. Prioridad Media — Typos botánicos/zoológicos y posible cruce taxonómico

Estos nombres científicos se extrajeron respetando la grafía de la fuente para revisión explícita del equipo lingüístico/botánico antes de corregirlos en BD:

| Hoja | Fila | Lema Namtrik | Texto en `.xlsm` | Hallazgo / Corrección sugerida |
| :--- | :--- | :--- | :--- | :--- |
| `5 TUSRMERA` | `R27` | `Isɵram (s., gén.)` | `Salvia: (Euphorbia peplus) es un género de plantas aromáticas...` | **Posible error de copiado desde `R23`** (`Tra latsɵ` *Lecherillo*, `Euphorbia peplus`). En `2 YATUL !R129`, `Isɵram` (*Salvia*) corresponde a `Salvia officinalis` (género *Salvia*, Lamiaceae). |
| `2 YATUL ` | `R131` | `Kamɵ (s.)` | `Vaccinuim corymbosum` | Typo de género: debería ser **`Vaccinium corymbosum`**. |
| `1 YA` | `R885` | `Impak (s.)` | `Asteraceae Smallanthus pyramidali` | Falta `s` final en epíteto: **`Smallanthus pyramidalis`**. |
| `5 TUSRMERA` | `R138` | `Tain (s.)` | `Asteraceae Smallanthus pyramidali` | Mismo typo: **`Smallanthus pyramidalis`**. |
| `1 YA` | `R854` | `Kuari ishik piship (sv.)` | `Bocona frutescens` | Typo de género (en `6 NAMUI!R169` aparece correcto): **`Bocconia frutescens`**. |
| `5 TUSRMERA` | `R93` | `Tsuk pu (sn.)` | `Poa Annua` | Epíteto específico en mayúscula: **`Poa annua`**. |
| `5 TUSRMERA` | `R89` | `Tsik kalla (sn.)` | `Prunus laurocerasus l.` | Autoridad Linneo en minúscula: **`Prunus laurocerasus L.`**. |
| `5 TUSRMERA` | `R110` | `Chichika (s.)` | `Diplostephium Cinerascens` | Epíteto en mayúscula: **`Diplostephium cinerascens`**. |
| `5 TUSRMERA` | `R124` | `Nintak kau (sn.)` | `Calceolaria Microbefaria` | Epíteto/subgénero en mayúscula; verificar binomio exacto. |
| `2 YATUL ` | `R97` | `Pullim kaltrul (s.)` | `Rubus glucus benth` | Epíteto y autoridad: **`Rubus glaucus Benth.`**. |
| `4 KAU USHAMERA` | `R23` | `Kúchi illi (s.)` | `othoprocta curvirostris.` | Género truncado/minúscula: **`Nothoprocta curvirostris`**. |
| `4 KAU USHAMERA` | `R52` | `Yash tsatsɵ (s.)` | `ensifera-ensifera` | Género en minúscula y guion: **`Ensifera ensifera`**. |
| `4 KAU USHAMERA` | `R57` | `Antul kim tsatsɵ (s.)` | `lafresnaya lafresnayi` | Género en minúscula: **`Lafresnaya lafresnayi`**. |
| `4 KAU USHAMERA` | `R60` | `Turtek / Ter` | `vanellus chilensis.` | Género en minúscula: **`Vanellus chilensis`**. |
| `4 KAU USHAMERA` | `R173` | `Kɵsapik (s.)` | `Féngodidae` | Grafía castellanizada: **`Phengodidae`**. |
| `4 KAU USHAMERA` | `R193` | `Turpɵlɵm / Waara` | `stictocephala bisonia` | Género en minúscula: **`Stictocephala bisonia`**. |

---

## 5. Prioridad Baja — Ortografía Namtrik, puntuación, abreviaturas y formato saneados automáticamente

Los casos siguientes ya son manejados de forma segura por el extractor de `Spec 019`, pero se reportan para limpiar la hoja maestra Excel en futuras entregas:

| Categoría | Hoja | Fila | Texto original en `.xlsm` | Tratamiento aplicado / Consulta |
| :--- | :--- | :--- | :--- | :--- |
| **Préstamo / grafía `o` en Namtrik** | `2 YATUL ` | `R162` | `Sauko (s., plac.)` | En Namtrik `o` se normaliza a `ɵ` (`Saukɵ`); además en `5 TUSRMERA!R144` aparece como `Saukku (s., plac.)`. Confirmar si se unifica la grafía (`Saukɵ` vs `Saukku`). |
| **Homóglifo cirílico `ө` (`U+04E9`)** | `4 KAU USHAMERA` | `A56` | `Anak map tsөnai (s.)` | Reemplazado automáticamente por `ɵ` latino (`U+0275`) → `Anak map tsɵnai`. |
| **Typo de abreviatura `ns.`** | `5 TUSRMERA` | `A76` | `Putir kau (ns.)` | Normalizado a `sn.` (*Sintagma Nominal*), conservando `etiquetaOriginal: "ns."`. |
| **Nota editorial `carácter`** | `1 YA` | `A575` | `Kɵntsɵ (s., carácter)` | Se extrae `categoriaGramatical: "s."` y se preserva `etiquetaOriginal: "s., carácter"` **sin** crear `carácter` en el catálogo de abreviaturas (`R-003`). Confirmar si es nota de dominio semántico (*carácter/temperamento*) o si debe eliminarse del paréntesis. |
| **Etiqueta `mamíf.` retirada en `0015`** | `2 YATUL ` | `A167` | `Waara (s., mamíf.)` | Se extrae `categoriaGramatical: "s."` sin reintroducir `mamíf.` al catálogo (criterio vigente de `0015`), preservando `etiquetaOriginal: "s., mamíf."`. |
| **Paréntesis desbalanceado (1/4)** | `1 YA` | `A536` | `Pacheetap (v., V.1) Pachaɵrɵp (v., V.2` | Cierre `)` restaurado automáticamente. |
| **Paréntesis desbalanceado (2/4)** | `1 YA` | `A666` | `Pishimpachik (s., V.1 Kɵtrakshinap (s., V.2)` | Cierre `)` entre `V.1` y `Kɵtrakshinap` restaurado automáticamente. |
| **Paréntesis desbalanceado (3/4)** | `SALUDOS` | `A31` | `Chikɵmɵ ka kualmaku? (loc.interj.), sing.)` | Saneado a `(loc. interj., sing.)`. |
| **Paréntesis desbalanceado (4/4)** | `4 KAU USHAMERA` | `A50` | `Yem wasrɵ (s., V.1) Kuskunku (s., plaqui., V.2))` | Paréntesis de cierre duplicado `))` saneado automáticamente. |
| **Etiqueta sin paréntesis** | `6 NAMUI NUPIRƟ` | `A50` | `Lektɵpantrik s.` | Interpretado como lema `Lektɵpantrik` + categoría `s.`. |
| **Hipervínculo incrustado en celda** | `5 TUSRMERA` | `C68` | `Uva cimarrona (Vitis tiliifolia Humb. & Bonpl. ex Schult.)` (enlace a `identify.plantnet.org`) | Se extrae solo el texto limpio y la referencia taxonómica, ignorando el enlace externo. |
| **Espacios no separables (`U+00A0`)** | Varias hojas | 61 celdas | Ej. `Carex\u00a0bonplandii\u00a0Kunth` (`5 TUSRMERA!C39`), `Musa paradisiaca\u00a0L.` (`2 YATUL !C87`) | Reemplazados automáticamente por espacios estándar y espacios dobles colapsados. |
| **Nombre de hoja con espacio final** | Libro `.xlsm` | Pestaña 3 | `'2 YATUL '` (espacio al final del nombre) | El extractor recorta el nombre al resolver encabezados; se sugiere renombrar la pestaña a `2 YA TUL` para consistencia. |
