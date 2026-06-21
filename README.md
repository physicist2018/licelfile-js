# licelfile-js

A JavaScript/TypeScript library for parsing, processing and saving **Licel format** data files — lidar measurement data from Licel transient recorders.

Licel — лидарный формат данных, используемый в атмосферном дистанционном зондировании. Библиотека полностью поддерживает чтение, запись и модификацию файлов этого формата, включая аналоговые (BT) и фотонные (BC) каналы, склейку каналов (BG), а также работу с наборами файлов через glob-маски и zip-архивы.

## Features

| Возможность | Описание |
|-------------|----------|
| **Parsing** | Парсинг бинарных Licel-файлов: извлечение метаданных и профилей измерений |
| **Data conversion** | Конвертация сырых little-endian int32 в float64 с поправкой на per-channel scaling |
| **Safe round-trip** | Сохранение → загрузка даёт идентичные данные; scaling обрабатывается прозрачно |
| **Glue** | Склейка аналогового и фотонного каналов одной длины волны с вычислением коэффициента k |
| **Trimming** | Обрезка профилей по максимальной высоте (setMaxDist) |
| **Pack operations** | Загрузка набора файлов по glob-маске, фильтрация, склейка, обрезка |
| **Zip support** | Загрузка из zip и сохранение в zip |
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
| `data` | `Map<string, LicelFile>` | Файлы, ключ — полный путь к файлу |
| `zipCompressionLevel` | `number` | Уровень сжатия zip (0–9, 0 = default) |

### Functions

#### File I/O

| Function | Description |
|----------|-------------|
| `loadLicelFile(fname: string): LicelFile` | Загрузка Licel-файла с диска |
| `loadLicelFileFromBuffer(buf: Buffer): LicelFile` | Загрузка из Buffer (без файловой системы) |
| `saveLicelFile(lf: LicelFile, fname: string): void` | Сохранение на диск |
| `writeLicelFileToBuffer(lf: LicelFile, fname: string): Buffer` | Сериализация в Buffer |

#### Profile operations

| Function | Description |
|----------|-------------|
| `selectProfile(lf, isPhoton, wavelength, polarization): LicelProfile \| undefined` | Поиск профиля по типу, длине волны и поляризации |
| `glue(lf, wvl, h1, h2, polarization): LicelProfile` | Склейка аналогового и фотонного каналов |
| `setMaxDistOnFile(lf, alt): void` | Обрезка всех профилей в файле до высоты `alt` (м) |
| `setMaxDistOnProfile(profile, alt): void` | Обрезка одного профиля |
| `scaleFactor(profile): number` | Вычисление scaling-фактора для профиля |
| `profileRaw(profile): Buffer` | Обратное масштабирование данных в сырой int32 LE |
| `isPhoton(profile): boolean` | Проверка: фотонный канал |
| `isAnalog(profile): boolean` | Проверка: аналоговый канал |
| `isGlued(profile): boolean` | Проверка: склеенный канал |

#### Pack operations

| Function | Description |
|----------|-------------|
| `newLicelPack(mask: string): LicelPack` | Загрузка файлов по glob-маске |
| `newLicelPackFromZip(zipPath: string): LicelPack` | Загрузка из zip-архива |
| `filterPack(pack, cond): LicelPack` | Фильтрация файлов (возвращает новый pack) |
| `filterProfilesInPack(pack, cond): LicelPack` | Фильтрация профилей, файлы без подходящих профилей исключаются |
| `packToProfilesList(pack): LicelProfile[]` | Все профили из всех файлов плоским списком |
| `filterProfilesList(pack, cond): LicelProfile[]` | Фильтрация профилей плоским списком |
| `selectProfiles(pack, isPhoton, wavelength, polarization): LicelProfile[]` | Выбор профилей по критериям |
| `gluePack(pack, wvl, h1, h2, polarization): void` | Склейка каналов во всех файлах пакета (mutates in place) |
| `setMaxDistOnPack(pack, alt): void` | Обрезка всех профилей во всех файлах |
| `savePack(pack): void` | Сохранение всех файлов на диск |
| `savePackToZip(pack, zipPath): void` | Сохранение всех файлов в zip-архив |

#### Utilities

| Function | Description |
|----------|-------------|
| `str2Bool(str): boolean` | Парсинг `"1"/"0"/"t"/"f"/"true"/"false"` |
| `str2Int(str): number` | Парсинг целого числа |
| `str2Float(str): number` | Парсинг числа с плавающей точкой |
| `parseTime(s): Date` | Парсинг даты/времени `DD/MM/YYYY HH:mm:ss` |
| `bytesToFloat64Array(b): Float64Array` | LE int32 Buffer → Float64Array |
| `float64ArrayToInt32Buffer(data): Buffer` | Float64Array → LE int32 Buffer (с округлением) |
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

### Загрузка и просмотр метаданных

```typescript
import { loadLicelFile } from 'licelfile-js';

const lf = loadLicelFile('data/measurement.licel');
console.log('Site:', lf.measurementSite);
console.log('Start:', lf.measurementStartTime);
console.log('Profiles:', lf.nDatasets);
console.log('Site:', lf.measurementSite);
console.log('Coordinates:', lf.longitude, lf.latitude);
```

### Загрузка из Buffer

```typescript
import { loadLicelFileFromBuffer } from 'licelfile-js';
import * as fs from 'fs';

const buf = fs.readFileSync('data/measurement.licel');
const lf = loadLicelFileFromBuffer(buf);
```

### Сохранение

```typescript
import { saveLicelFile, writeLicelFileToBuffer } from 'licelfile-js';

// На диск
saveLicelFile(lf, 'output.dat');

// В Buffer
const buf = writeLicelFileToBuffer(lf, 'output.dat');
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

```typescript
import { glue } from 'licelfile-js';

// Склейка 355 нм: аналог + фотон, вычисление коэффициента k в диапазоне [500; 2000] м
const glued = glue(lf, 355, 500, 2000, '');
console.log('Glued device ID:', glued.deviceID); // "BG"
console.log('Data length:', glued.data.length);
```

Алгоритм склейки:
1. Находится аналоговый и фотонный профили для указанной длины волны
2. В диапазоне `[h1, h2]` вычисляется среднее отношение `k = mean(analog[i] / photon[i])`
3. Результирующий профиль: аналог до `h1`, среднее в `[h1, h2]`, `k × photon` после `h2`

### Обрезка по высоте

```typescript
import { setMaxDistOnFile } from 'licelfile-js';

// Обрезать все профили до 7500 м
// (при binWidth=7.5 м это даст 1000 точек)
setMaxDistOnFile(lf, 7500);
```

### Работа с набором файлов (pack)

```typescript
import {
  newLicelPack,
  filterPack,
  filterProfilesInPack,
  selectProfiles,
  gluePack,
  setMaxDistOnPack,
  savePack,
  packToProfilesList,
} from 'licelfile-js';

// Загрузка всех .licel файлов из директории
const pack = newLicelPack('data/*.licel');
console.log('Files:', pack.data.size);
console.log('Time range:', pack.startTime, '—', pack.stopTime);

// Фильтрация файлов по условию
const sitePack = filterPack(pack, (lf) => lf.measurementSite === 'Observatory');

// Выбор фотонных профилей 1064 нм
const photon1064 = selectProfiles(pack, true, 1064, '');
console.log('Found:', photon1064.length);

// Склейка во всех файлах
gluePack(pack, 355, 500, 2000, '');

// Обрезка всех профилей
setMaxDistOnPack(pack, 15000);

// Сохранение
savePack(pack);

// Получение плоского списка
const allProfiles = packToProfilesList(pack);
```

### Фильтрация профилей

```typescript
import { filterProfilesInPack, filterProfilesList } from 'licelfile-js';

// Оставить только аналоговые профили, файлы без них исключить
const analogPack = filterProfilesInPack(pack, (pr) => !pr.photon);

// Получить плоский список аналоговых профилей
const analogList = filterProfilesList(pack, (pr) => !pr.photon);
```

### Zip-архивы

```typescript
import { newLicelPackFromZip, savePackToZip } from 'licelfile-js';

// Загрузка из zip
const pack = newLicelPackFromZip('archive.zip');

// Сохранение в zip
savePackToZip(pack, 'output.zip');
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
const original = loadLicelFile('input.licel');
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
│   ├── index.ts          # Точка входа — реэкспорт всего публичного API
│   ├── types.ts          # Интерфейсы LicelFile, LicelProfile, LicelPack
│   ├── constants.ts      # Константы формата
│   ├── utils.ts          # Утилиты (парсинг, конвертация данных)
│   ├── parser.ts         # Загрузка и парсинг .licel файлов
│   ├── serializer.ts     # Сериализация в Buffer и сохранение на диск
│   ├── profile.ts        # Работа с профилями
│   ├── file.ts           # Операции над файлами (select, glue, trim)
│   ├── pack.ts           # Операции над наборами файлов
│   └── __tests__/
│       └── licelfile.test.ts
├── testdata/
│   └── b2651321.051986   # Тестовый .licel файл
├── dist/                 # Скомпилированный JavaScript
├── tsconfig.json
├── jest.config.js
├── package.json
└── README.md
```

### Scripts

```bash
npm run build    # Компиляция TypeScript → dist/
npm test         # Запуск тестов
npm run test:watch  # Запуск тестов в watch-режиме
```

### Dependencies

- **Production**: `adm-zip` — работа с zip-архивами
- **Dev**: `typescript`, `jest`, `ts-jest`, `@types/node`, `@types/jest`, `@types/adm-zip`

### Testing

Тесты используют реальный .licel файл из директории `testdata/`. Покрытие включает:

- Парсинг метаданных и 12 профилей
- Проверку scaling-факторов для аналоговых и фотонных каналов
- Склейку (glue) 355 нм
- Полный round-trip: проверка идентичности всех 196 560 точек (12 × 16380)
- Байт-экзактный roundtrip (двойная сериализация)
- `profileRaw → scale → восстановление исходных данных`
- Все функции pack (glob, zip, filter, glue, trim, save)
- Roundtrip с модификациями (обрезка, добавление glued-профиля)

```bash
npm test
# 58 tests, 58 passed
```

## License

LGPL-3.0
