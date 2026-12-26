# Bezdroża 4x4

Trójwymiarowa gra terenowa w otwartym świecie: 18 miejsc, 24 misje, 13 rodzajów podłoża, asfaltowa droga ze zjazdami, wydmy, góry, las i bagna, w których auto naprawdę grzęźnie. Działa w przeglądarce i jako aplikacja na Androida 7.0 lub nowszego.

**Aplikacja:** [android/bezdroza.apk](https://github.com/Sajmon12235/off-road/raw/main/android/bezdroza.apk)

## Jak działa aktualizacja

Aplikacja czyta `game/version.json` z gałęzi `main`. Gdy numer `build` jest wyższy niż w telefonie, lobby proponuje pobranie. Pobierane są tylko zmienione pliki, każdy ze sprawdzoną sumą SHA-256. Zapisy zostają.

Nowa wersja gry:

1. Zmień pliki w `game/`.
2. Uruchom `python3 tools/wersja.py 1.2 "Co nowego"`.
3. Wypchnij zmiany na `main`.

Zmiana samej aplikacji (`android/`) wymaga nowego APK: podnieś `SHELL` w `MainActivity.java` i użyj `tools/zbuduj_apk.sh` z tym samym kluczem podpisu. Klucza nie wolno dodawać do repozytorium.

## Uruchomienie na komputerze

`cd game && python3 -m http.server`, a potem otwórz `http://localhost:8000`.

## Licencje

- Model auta: "A Land Explorer (Free)" (https://sketchfab.com/3d-models/a-land-explorer-free-343551d39d87444997962ed73a924917), autor Danila Davydov (https://sketchfab.com/daniladavydov), licencja CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Zmiany: oddzielone koła, zmniejszone tekstury i siatka.
- Drugie auto: "U469" (https://sketchfab.com/3d-models/u469-b5a9f983a5a143f2a6994e083ef2b867), autor buh (https://sketchfab.com/buh-late), licencja CC BY 4.0. Zmiany: zmniejszone tekstury, inny format siatki (`tools/konwertuj_u469.py`).
- "Land Rover Defender" (https://sketchfab.com/3d-models/land-rover-defender-7c482fc5dffa419888482d104e1621d2), autor zhe_kan (https://sketchfab.com/zhe_kan), licencja CC BY 4.0. Zmiany: mniej trójkątów, mniejsze tekstury, inna tablica rejestracyjna.
- "2007 Jeep Wrangler Rubicon" (https://sketchfab.com/3d-models/2007-jeep-wrangler-rubicon-693abb51754b46e28edd06c2c9b6b861), autor Ddiaz Design (https://sketchfab.com/ddiaz-design), licencja **CC BY-NC-SA 4.0** (http://creativecommons.org/licenses/by-nc-sa/4.0/). Zmiany: mniej trójkątów, mniejsze tekstury. Pliki `game/wrangler*` są na tej samej licencji i **nie wolno ich używać komercyjnie**: przed zarabianiem na grze trzeba usunąć to auto.
- "2024 Ford F-150 Raptor R" (https://sketchfab.com/3d-models/2024-ford-f-150-raptor-r-9fbd01c5acfb45e7a7bbdf4c8e2c4aa8), autor VTX (https://sketchfab.com/VTX_car), licencja **CC BY-NC-SA 4.0** (http://creativecommons.org/licenses/by-nc-sa/4.0/). Zmiany: mniej trójkątów, mniejsze tekstury, usunięty silnik pod maską, przyciemnienia wpisane w tekstury. Pliki `game/raptor*` są na tej samej licencji i **nie wolno ich używać komercyjnie**: przed zarabianiem na grze trzeba usunąć to auto.
- Opony: "Off-road Tires" (https://sketchfab.com/3d-models/off-road-tires-187ec95da53843cb83b0412bcd97e836), autor ROY (https://sketchfab.com/roy.gearloft.in), licencja CC BY 4.0. Zmiany: mniej trójkątów, inne kolory felg.
- Zawieszenie: "4x4 Independent RH Front Suspension" (https://sketchfab.com/3d-models/4x4-independent-rh-front-suspension-9370e6646483425a9ce873e7cc66e23a), autor Unforgettable Name (https://sketchfab.com/UnforgettableName), licencja **CC BY-NC 4.0** (http://creativecommons.org/licenses/by-nc/4.0/). Zmiany: mniej trójkątów, ruchome wahacze, odbicie na lewą stronę. **Tylko użytek niekomercyjny.**
- Dźwięki silników: nagrania wygenerowane przez autora gry w ElevenLabs (https://elevenlabs.io), pocięte na pętle skryptem `tools/nagrania.py`. Obowiązują warunki planu ElevenLabs.
- three.js: MIT, `game/vendor/three-LICENSE.txt`.
- Saira Condensed: OFL, `game/vendor/saira-LICENSE.txt`.
