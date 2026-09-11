# licelfile-js

A JavaScript/TypeScript library for parsing, processing and saving **Licel format** data files — lidar measurement data from Licel transient recorders.

Licel — лидарный формат данных, используемый в атмосферном дистанционном зондировании. Библиотека полностью поддерживает чтение, запись и модификацию файлов этого формата, включая аналоговые (BT) и фотонные (BC) каналы, склейку каналов (BG), а также работу с наборами файлов и zip-архивами.

Библиотека **работает и в браузере, и в Node.js**: основной API не использует Node-специфичные модули и оперирует нативным `Uint8Array`. Файловые обёртки (пути, glob-маски, zip на диске) вынесены в отдельный подпункт `licelfile-js/node`.

## Features

| Возможность | Описание |
|-------------|----------|
| **Browser support** | Платформенно-нейтральное ядро: только `Uint8Array`, без `fs`/`path`/`Buffer`; готово для браузерных бандлеров |
| **Parsing** | Парсинг бинарных Licel-файлов: извлечение метаданных и профилей измерений |
| **Data conversion** | Конвертация сырых little-endian int32 в float64 с поправкой на per-channel scaling |
| **Safe round-trip** | Сохранение → загрузка даёт идентичные данные; scaling обрабатывается прозрачно |
| **Glue** | Склейка аналогового и фотонного каналов одной длины волны с вычислением коэффициента k |
| **Trimming** | Обрезка профилей по максимальной высоте (setMaxDist) |
| **Pack operations** | Загрузка набора файлов из байтов/zip (in-memory), фильтрация, склейка, обрезка |
| **Zip support** | Чтение/запись zip-архивов in-memory (fflate), в браузере и в Node |
| **Profile selection** | Выбор профилей по типу (photon/analog), длине волны и поляризации |

## Installation

```bash
npm install licelfile-js
```

## API Reference

### Types

#### `LicelFile`

Одно измерение с метаданными и массивом профилей.

| Field | Type | Description |
|-------|------|-------------|
| `measurementSite` | `string` | Местоположение измерения |
| `measurementStartTime` | `Date` | Время начала |
| `measurementStopTime` | `Date` | Время окончания |
| `altitudeAboveSeaLevel` | `number` | Высота лидара над уровнем моря (м) |
| `longitude` | `number` | Долгота (градусы) |
| `latitude` | `number` | Широта (градусы) |
| `zenith` | `number` | Зенитный угол (градусы) |
| `laser1NShots` | `number` | Лазер 1: количество выстрелов |
| `laser1Freq` | `number` | Лазер 1: частота (Гц) |
| `laser2NShots` | `number` | Лазер 2: количество выстрелов |
| `laser2Freq` | `number` | Лазер 2: частота (Гц) |
| `nDatasets` | `number` | Количество каналов в файле |
| `laser3NShots` | `number` | Лазер 3: количество выстрелов |
| `laser3Freq` | `number` | Лазер 3: частота (Гц) |
| `fileLoaded` | `boolean` | Флаг успешной загрузки |
| `profiles` | `LicelProfile[]` | Массив профиелей (их количество равно nDatasets) |

#### `LicelProfile`

Один канал измерения.

| Field | Type | Description |
|-------|------|-------------|
| `active` | `boolean` | Канал активен |
| `photon` | `boolean` | Режим счёта фотонов (true) или аналоговый (false) |
| `laserType` | `number` | Тип лазера |
| `nDataPoints` | `number` | Количество точек данных |
| `reserved` | `[number, number, number]` | Зарезервированные поля |
| `highVoltage` | `number` | Высокое напряжение |
| `binWidth` | `number` | Ширина бина (метры) |
| `wavelength` | `number` | Длина волны (нм) |
| `polarization` | `string` | Поляризация (`""`, `"o"`, `"p"`, `"s"`) |
| `binShift` | `number` | сдвиг бина, целое число (основные бины, целое число, округленное в меньшую сторону, 2 цифры, 00, если не поддерживается, или ноль) |
| `decBinShift` | `number` | десятичные разряды сдвига бина (3 цифры, 000, если не поддерживается, или ноль) |
| `adcBits` | `number` | Разрядность АЦП |
| `nShots` | `number` | Количество выстрелов |
| `discrLevel` | `number` | уровень дискриминатора или диапазон данных АЦП (период одной цифры 4/3 цифры) |
| `deviceID` | `string` | Идентификатор устройства: `"BT"` (analog), `"BC"` (photon), `"BG"` (glued) |
| `nCrate` | `number` | Номер крейта |
| `data` | `Float64Array` | Масштабированные данные |

#### `LicelPack`

Коллекция файлов (одна сессия измерений).

| Field | Type | Description |
|-------|------|-------------|
| `startTime` | `Date` | Самое раннее время начала среди всех файлов |
| `stopTime` | `Date` | Самое позднее время окончания среди всех файлов |
| `data` | `Map<string, LicelFile>` | Файлы, ключ — имя/путь файла |
| `zipCompressionLevel` | `number` | Уровень сжатия zip (0 = default) |

### Functions

Все бинарные данные передаются и возвращаются как `Uint8Array` (в Node `Buffer` — подкласс `Uint8Array`, поэтому передача `Buffer` тоже работает).

#### File I/O — ядро (браузер + Node)

| Function | Description |
|----------|-------------|
| `loadLicelFileFromBuffer(buf: Uint8Array): LicelFile` | Загрузка из байтов (например, `fetch(...).arrayBuffer()`) |
| `writeLicelFileToBuffer(lf: LicelFile, fname: string): Uint8Array` | Сериализация в байты |

#### File I/O — Node.js (`import from 'licelfile-js/node'`)

| Function | Description |
|----------|-------------|
| `loadLicelFile(fname: string): LicelFile` | Загрузка Licel-файла с диска |
| `saveLicelFile(lf: LicelFile, fname: string): void` | Сохранение на диск |
| `saveFile(lf: LicelFile, fname: string): void` | Алиас `saveLicelFile` |

#### Profile operations

| Function | Description |
|----------|-------------|
| `selectProfile(lf, isPhoton, wavelength, polarization): LicelProfile \| undefined` | Поиск профиля по типу, длине волны и поляризации |
| `glue(lf, wvl, h1, h2, polarization): LicelProfile` | Склейка аналогового и фотонного каналов (deviceID=`"BG"`, аналоговый уровень) |
| `glueToAnalog(lf, wvl, h1, h2, polarization): LicelProfile` | Склейка, результат на аналоговом уровне (deviceID=`"BT"`, `photon=false`) |
| `glueToPhoton(lf, wvl, h1, h2, polarization): LicelProfile` | Склейка, результат на фотонном уровне (deviceID=`"BC"`, `photon=true`) |
| `setMaxDistOnFile(lf, alt): void` | Обрезка всех профилей в файле до высоты `alt` (м) |
| `setMaxDistOnProfile(profile, alt): void` | Обрезка одного профиля |
| `scaleFactor(profile): number` | Вычисление scaling-фактора для профиля |
| `profileRaw(profile): Uint8Array` | Обратное масштабирование данных в сырой int32 LE |
| `isPhoton(profile): boolean` | Проверка: фотонный канал |
| `isAnalog(profile): boolean` | Проверка: аналоговый канал |
| `isGlued(profile): boolean` | Проверка: склеенный канал |

#### Pack operations — ядро (браузер + Node)

| Function | Description |
|----------|-------------|
| `newLicelPackFromEntries(entries): LicelPack` | Загрузка pack из пар `[имя, Uint8Array]` |
| `newLicelPackFromZipBuffer(zipBytes: Uint8Array): LicelPack` | Загрузка pack из zip-архива in-memory |
| `savePackToZipBuffer(pack): Uint8Array` | Сериализация pack в zip-архив in-memory |
| `filterPack(pack, cond): LicelPack` | Фильтрация файлов (возвращает новый pack) |
| `filterProfilesInPack(pack, cond): LicelPack` | Фильтрация профилей, файлы без подходящих профилей исключаются |
| `packToProfilesList(pack): LicelProfile[]` | Все профили из всех файлов плоским списком |
| `filterProfilesList(pack, cond): LicelProfile[]` | Фильтрация профилей плоским списком |
| `selectProfiles(pack, isPhoton, wavelength, polarization): LicelProfile[]` | Выбор профилей по критериям |
| `gluePack(pack, wvl, h1, h2, polarization): void` | Склейка каналов во всех файлах, добавляет BG-профиль (mutates in place) |
| `gluePackToAnalog(pack, wvl, h1, h2, polarization): void` | Склейка к аналоговому уровню, **заменяет** оригинальный BT-профиль |
| `gluePackToPhoton(pack, wvl, h1, h2, polarization): void` | Склейка к фотонному уровню, **заменяет** оригинальный BC-профиль |
| `setMaxDistOnPack(pack, alt): void` | Обрезка всех профилей во всех файлах |

#### Pack operations — Node.js (`import from 'licelfile-js/node'`)

| Function | Description |
|----------|-------------|
| `newLicelPack(mask: string): LicelPack` | Загрузка файлов по glob-маске |
| `newLicelPackFromZip(zipPath: string): LicelPack` | Загрузка из zip-архива на диске |
| `savePack(pack): void` | Сохранение всех файлов на диск |
| `savePackToZip(pack, zipPath): void` | Сохранение всех файлов в zip-архив на диске |

#### Utilities

| Function | Description |
|----------|-------------|
| `str2Bool(str): boolean` | Парсинг `"1"/"0"/"t"/"f"/"true"/"false"` |
| `str2Int(str): number` | Парсинг целого числа |
| `str2Float(str): number` | Парсинг числа с плавающей точкой |
| `parseTime(s): Date` | Парсинг даты/времени `DD/MM/YYYY HH:mm:ss` |
| `bytesToFloat64Array(b): Float64Array` | LE int32 `Uint8Array` → Float64Array |
| `float64ArrayToInt32Buffer(data): Uint8Array` | Float64Array → LE int32 `Uint8Array` (с округлением) |
| `btoi(b): number` | `true` → 1, `false` → 0 |
| `isValidFilename(filename): boolean` | Валидация имени файла (`^[a-z].*\..+`) |

#### Constants

| Constant | Value | Description |
|----------|-------|-------------|
| `LICEL_MAX_HEADER_LEN` | `80` | Максимальная длина строки заголовка |
| `LICEL_MAX_RESERVED` | `3` | Количество зарезервированных полей |
| `DEVICE_ID_PHOTON` | `"BC"` | Device ID для фотонного канала |
| `DEVICE_ID_ANALOG` | `"BT"` | Device ID для аналогового канала |
| `DEVICE_ID_GLUED` | `"BG"` | Device ID для склеенного канала |

## Usage

### Браузер: загрузка по сети и парсинг

```typescript
import { loadLicelFileFromBuffer } from 'licelfile-js';

const res = await fetch('data/measurement.licel');
const bytes = new Uint8Array(await res.arrayBuffer());
const lf = loadLicelFileFromBuffer(bytes);

console.log('Site:', lf.measurementSite);
console.log('Start:', lf.measurementStartTime);
console.log('Profiles:', lf.nDatasets);
```

### Браузер: загрузка через `<input type="file">`

```typescript
import { loadLicelFileFromBuffer } from 'licelfile-js';

input.addEventListener('change', async () => {
  const file = input.files[0];
  const lf = loadLicelFileFromBuffer(new Uint8Array(await file.arrayBuffer()));
  console.log('Site:', lf.measurementSite);
});
```

### Node.js: загрузка с диска

```typescript
// Внимание: файловые обёртки живут в подпункте 'licelfile-js/node'
import { loadLicelFile } from 'licelfile-js/node';

const lf = loadLicelFile('data/measurement.licel');
console.log('Site:', lf.measurementSite);
```

### Сериализация

```typescript
import { writeLicelFileToBuffer } from 'licelfile-js';
import { saveLicelFile } from 'licelfile-js/node';

// В байты (браузер: можно сохранить как Blob / File)
const bytes = writeLicelFileToBuffer(lf, 'output.dat');

// На диск (Node.js)
saveLicelFile(lf, 'output.dat');
```

### Выбор профиля

```typescript
import { selectProfile, isAnalog, isPhoton } from 'licelfile-js';

// Аналоговый канал 355 нм, любая поляризация
const analog355 = selectProfile(lf, false, 355, '');
if (analog355) {
  console.log('Data points:', analog355.data.length);
  console.log('Bin width:', analog355.binWidth, 'm');
}

// Фотонный канал 532 нм, поляризация 's'
const photon532s = selectProfile(lf, true, 532, 's');
```

### Склейка каналов (glue)

Библиотека предоставляет три варианта склейки, различающихся уровнем результирующего сигнала и значением `deviceID`:

| Функция | `deviceID` | `photon` | Уровень данных | Дальняя зона |
|---------|------------|----------|----------------|--------------|
| `glue` | `"BG"` | `false` | Аналоговый | `k × photon[i]` |
| `glueToAnalog` | `"BT"` | `false` | Аналоговый | `k × photon[i]` |
| `glueToPhoton` | `"BC"` | `true` | Фотонный | `photon[i]` |

```typescript
import { glue, glueToAnalog, glueToPhoton } from 'licelfile-js';

// Вариант 1 — glue (deviceID="BG", обратная совместимость)
const glued1 = glue(lf, 355, 500, 2000, '');
console.log('Glued device ID:', glued1.deviceID); // "BG"

// Вариант 2 — glueToAnalog (deviceID="BT", photon=false, данные на уровне аналога)
const glued2 = glueToAnalog(lf, 355, 500, 2000, '');
console.log('Analog-level device ID:', glued2.deviceID); // "BT"

// Вариант 3 — glueToPhoton (deviceID="BC", photon=true, данные на уровне фотона)
const glued3 = glueToPhoton(lf, 355, 500, 2000, '');
console.log('Photon-level device ID:', glued3.deviceID); // "BC"
// Дальняя зона (i > h2/бины) совпадает с исходным фотонным каналом
```

Алгоритм склейки:
1. Находится аналоговый и фотонный профили для указанной длины волны
2. В диапазоне `[h1, h2]` вычисляется среднее отношение `k = mean(analog[i] / photon[i])`
3. **Для аналогового уровня** (`glue`, `glueToAnalog`): аналог до `h1`, среднее в `[h1, h2]`, `k × photon` после `h2`
4. **Для фотонного уровня** (`glueToPhoton`): `analog/k` до `h1`, среднее в `[h1, h2]`, `photon` после `h2`

Оба уровня (`glueToAnalog.data / k ≈ glueToPhoton.data`) представляют одну и ту же физическую кривую, но в разных единицах шкалы.

### Обрезка по высоте

```typescript
import { setMaxDistOnFile } from 'licelfile-js';

// Обрезать все профили до 7500 м
// (при binWidth=7.5 м это даст 1000 точек)
setMaxDistOnFile(lf, 7500);
```

### Работа с набором файлов (pack) в браузере

```typescript
import {
  newLicelPackFromEntries,
  filterPack,
  selectProfiles,
  gluePack,
  setMaxDistOnPack,
} from 'licelfile-js';

// Соберите пары [имя, байты] — например, из нескольких fetch-ответов
const entries: Array<[string, Uint8Array]> = [
  ['b2651321.051986', bytes1],
  ['b2651322.051986', bytes2],
];
const pack = newLicelPackFromEntries(entries);

// Фильтрация файлов по условию
const sitePack = filterPack(pack, (lf) => lf.measurementSite === 'Observatory');

// Склейка во всех файлах
gluePack(pack, 355, 500, 2000, '');

// Обрезка всех профилей
setMaxDistOnPack(pack, 15000);
```

### Pack + zip in-memory (браузер и Node)

```typescript
import {
  newLicelPackFromZipBuffer,
  savePackToZipBuffer,
  newLicelPackFromEntries,
} from 'licelfile-js';

// Zip-архив уже в памяти (скачан/загружен пользователем)
const pack = newLicelPackFromZipBuffer(zipBytes);
console.log('Files:', pack.data.size);

// Обратно в zip-байты (браузер: Blob из bytes, Node: writeFileSync)
const outZip = savePackToZipBuffer(pack);
```

### Pack в Node.js (glob и zip на диске)

```typescript
import {
  newLicelPack,
  filterProfilesInPack,
  selectProfiles,
  savePack,
  savePackToZip,
  newLicelPackFromZip,
} from 'licelfile-js/node';

// Загрузка всех .licel файлов из директории по glob-маске
const pack = newLicelPack('data/*.licel');
console.log('Files:', pack.data.size);
console.log('Time range:', pack.startTime, '—', pack.stopTime);

// Сохранение на диск / в zip
savePack(pack);
savePackToZip(pack, 'output.zip');

// Чтение обратно из zip
const fromZip = newLicelPackFromZip('output.zip');
```

### Фильтрация профилей

```typescript
import { filterProfilesInPack, filterProfilesList } from 'licelfile-js';

// Оставить только аналоговые профили, файлы без них исключить
const analogPack = filterProfilesInPack(pack, (pr) => !pr.photon);

// Получить плоский список аналоговых профилей
const analogList = filterProfilesList(pack, (pr) => !pr.photon);
```

## Licel Format

Формат Licel — текстово-бинарный:

```
Line 1:  filename (78 chars, padded with spaces) \r\n
Line 2:  site start_date start_time stop_date stop_time altitude longitude latitude zenith \r\n
Line 3:  laser1_nshots laser1_freq laser2_nshots laser2_freq ndatasets laser3_nshots laser3_freq \r\n
<profile headers — одна строка на профиль> \r\n
\r\n  (separator)
<binary data — int32 LE, один блок на профиль> \r\n
```

Каждая строка текстового заголовка — ровно 78 символов + `\r\n`.

Профили бывают трёх типов:
- **BT** (Analog) — аналоговый канал
- **BC** (Photon Counting) — фотонный канал
- **BG** (Glued) — результат склейки BT + BC

Scaling-факторы:
- Фотонный канал: `1.0 / (nShots × 0.05)`
- Аналоговый канал: `discrLevel × 1000.0 / (2^adcBits × nShots)`

## Round-trip guarantee

save → load даёт идентичные данные по всем метаданным и значениям профилей. Scaling обрабатывается прозрачно: при сохранении данные делятся на scaling-фактор и округляются до int32, при загрузке умножаются обратно.

```typescript
import { loadLicelFileFromBuffer, writeLicelFileToBuffer } from 'licelfile-js';

const original = loadLicelFileFromBuffer(bytes);
const buf = writeLicelFileToBuffer(original, 'input.licel');
const restored = loadLicelFileFromBuffer(buf);

// Метаданные совпадают
console.log(restored.measurementSite === original.measurementSite); // true

// Данные профилей совпадают (с точностью до округления int32)
console.log(restored.profiles[0].data[0] === original.profiles[0].data[0]); // true
```

## Development

### Project structure

```
licelfile-js/
├── src/
│   ├── index.ts          # Точка входа — платформенно-нейтральный публичный API (браузер + Node)
│   ├── node.ts           # Node.js-обёртки (fs/glob/zip на диске) — подпункт 'licelfile-js/node'
│   ├── types.ts          # Интерфейсы LicelFile, LicelProfile, LicelPack
│   ├── constants.ts      # Константы формата
│   ├── bytes.ts          # Нейтральные байтовые хелперы (ascii, int32 LE, concat)
│   ├── utils.ts          # Утилиты (парсинг, конвертация данных)
│   ├── parser.ts         # Парсинг .licel файлов из Uint8Array
│   ├── serializer.ts     # Сериализация в Uint8Array
│   ├── profile.ts        # Работа с профилями
│   ├── file.ts           # Операции над файлами (select, glue, trim)
│   ├── pack.ts           # Чистые операции над наборами файлов + zip in-memory
│   └── __tests__/
│       ├── licelfile.test.ts   # Основные тесты (Node-окружение)
│       └── browser.test.ts     # Смоук-тест: сборка для браузера без Node-глобалов
├── testdata/
│   └── b2651321.051986   # Тестовый .licel файл
├── dist/                 # dist/cjs (CommonJS), dist/esm (ES modules)
├── tsconfig.json
├── jest.config.js
├── package.json
└── README.md
```

### Scripts

```bash
npm run build    # Чистая сборка: CJS (tsc) + ESM (esbuild) в dist/
npm test         # Запуск тестов (включая browser smoke-тест)
npm run test:watch  # Запуск тестов в watch-режиме
```

### Dependencies

- **Production**: `fflate` — zip/unzip (кросс-платформенный, без зависимостей)
- **Dev**: `typescript`, `jest`, `ts-jest`, `@types/node`, `@types/jest`, `esbuild`

### Entry points (package exports)

| Import | Содержимое |
|--------|------------|
| `licelfile-js` | Ядро: парсинг/сериализация/профили/чистые pack-операции + zip in-memory. Без Node-модулей |
| `licelfile-js/node` | Node.js-обёртки: `loadLicelFile`, `saveLicelFile`, `newLicelPack`, `newLicelPackFromZip`, `savePack`, `savePackToZip`, `saveFile` |

### Testing

Тесты используют реальный .licel файл из директории `testdata/`. Покрытие включает:

- Парсинг метаданных и 12 профилей
- Проверку scaling-факторов для аналоговых и фотонных каналов
- Склейку (glue, glueToAnalog, glueToPhoton) 355 нм
- Полный round-trip: проверка идентичности всех 196 560 точек (12 × 16380)
- Байт-экзактный roundtrip (двойная сериализация)
- `profileRaw → scale → восстановление исходных данных`
- Все функции pack (entries/zip/glob, filter, glue/gluePackToAnalog/gluePackToPhoton, trim, save)
- Roundtrip с модификациями (обрезка, добавление glued-профиля)
- Browser smoke-тест: сборка ядра esbuild'ом под браузер и round-trip в окружении без `Buffer`/`process`/`require`

```bash
npm test
# 70 tests, 70 passed
```

## License

LGPL-3.0

## Благодарности
Если кому-то эта библиотека окажется полезной, пожалуйста сошлитесь на проект на GitHub ([licelfile-js](https://github.com/physicist2018/licelfile-js)) в своей публикации.
