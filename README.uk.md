# МанґаСіч

[English](README.md) · Українська

[Сайт проєкту](https://smyhlin.github.io/mangasich/) · [![Build and publish](https://github.com/smyhlin/mangasich/actions/workflows/mangasich.yml/badge.svg?branch=main)](https://github.com/smyhlin/mangasich/actions/workflows/mangasich.yml)

Один репозиторій Mihon для читання манґи, манхви й коміксів українською. Кожен сайт лишається окремим розширенням.

## Додати в Mihon

Додай цей URL у налаштуваннях репозиторіїв розширень Mihon:

```text
https://raw.githubusercontent.com/smyhlin/mangasich/repo/index.pb
```

Стартові модулі: **ComixTopia, DGManga, Faust, HoneyManga, MANGA/in/UA, Mangarama, UAManga, Zenko**.

**Підпис.** Розширення МанґаСіч мають власний підпис. Якщо вже встановлена збірка того самого пакета з іншого репозиторію, Android не дозволить оновити її поверх. Зроби резервну копію Mihon перед переходом і замінюй лише ті розширення, які хочеш брати звідси.

## Як це працює

- `main`: код. GitHub Actions будує й підписує модулі під `src/uk` та перевіряє, що в індексі немає джерел іншими мовами.
- `repo`: публічні APK, JAR, іконки та індекс. Гілка оновлюється лише після успішної збірки і перевірки сертифікатів.
- Сайти не дзеркалюються: Mihon завантажує матеріали напряму з відповідного джерела.
- Нові сайти додаємо після перевірки каталогу, пошуку та читання. Стартовий набір не претендує на повне покриття.

Інфраструктура та сім початкових модулів походять із [Keiyoushi extensions-source](https://github.com/keiyoushi/extensions-source/tree/7bb965251fc13f10b1ce362619d6edd1db4da5ef); див. `LICENSE` та `UPSTREAM.md`. МанґаСіч є окремим репозиторієм, не офіційним дзеркалом Keiyoushi.
