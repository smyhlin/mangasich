package eu.kanade.tachiyomi.extension.uk.uamanga

import keiyoushi.source.model.MangasPage
import keiyoushi.source.model.Page
import keiyoushi.source.model.SChapter
import keiyoushi.source.model.SManga
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okio.ByteString.Companion.decodeBase64
import org.jsoup.nodes.Document
import java.io.IOException
import java.math.BigDecimal
import java.time.Instant
import java.time.format.DateTimeParseException

internal object UAMangaData {
    private val json = Json { ignoreUnknownKeys = true }
    private val slug = Regex("[a-z0-9]+(?:-[a-z0-9]+)*")
    private val chapterSlug = Regex("chapter-[0-9]+(?:-[0-9]+)?")

    fun titleSlug(
        url: HttpUrl,
        base: HttpUrl,
    ): String? {
        if (!url.isHttps || url.host != base.host || url.port != base.port || url.username.isNotEmpty() ||
            url.password.isNotEmpty()
        ) {
            return null
        }
        val segments = url.pathSegments.dropLastWhile { it.isEmpty() }
        if (segments.size !in 2..3 || segments[0] != "title") return null
        if (segments.size == 3 && !chapterSlug.matches(segments[2])) return null
        return segments[1].takeIf(slug::matches)
    }

    fun catalog(
        body: String,
        page: Int,
        base: HttpUrl,
    ): MangasPage {
        val data = json.decodeFromString<CatalogPage>(body)
        val mangas =
            data.items.distinctBy { it.slug }.map { item ->
                if (!slug.matches(item.slug) || item.name.isBlank()) throw IOException("Некоректний тайтл у каталозі UAManga.")
                SManga(
                    url = "/title/${item.slug}",
                    title = item.name,
                    thumbnailUrl = item.cover?.let { imageUrl(it, base) },
                    status = status(item.status),
                )
            }
        return MangasPage(mangas, hasNextPage = data.next == page + 1 && mangas.isNotEmpty())
    }

    fun details(
        body: String,
        titleSlug: String,
        base: HttpUrl,
    ): SManga {
        val item = json.decodeFromString<TitleDetails>(body)
        if (item.slug != titleSlug || item.name.isBlank()) {
            throw IOException("UAManga повернула дані іншого або неназваного тайтлу.")
        }
        val alternate =
            (listOfNotNull(item.englishName) + item.aliases)
                .map(String::trim)
                .filter { it.isNotEmpty() && it != item.name }
                .distinct()
        return SManga(
            url = "/title/$titleSlug",
            title = item.name,
            thumbnailUrl = item.cover?.let { imageUrl(it, base) },
            description =
                listOfNotNull(
                    item.description?.trim()?.ifBlank { null },
                    item.year?.takeIf { it > 0 }?.let { "Рік: $it" },
                    alternate.takeIf { it.isNotEmpty() }?.joinToString("\n", prefix = "Альтернативні назви:\n"),
                ).joinToString("\n\n").ifBlank { null },
            genres = (item.genres + item.tags).map { it.label }.distinct(),
            status = status(item.status),
            initialized = true,
        )
    }

    fun details(
        doc: Document,
        titleSlug: String,
        base: HttpUrl,
    ): SManga {
        val title =
            doc.selectFirst("h1.title-name")?.text()?.takeIf { it.isNotBlank() }
                ?: throw IOException("Не вдалося прочитати назву тайтлу UAManga.")
        val paragraphs = doc.select(".desc__text p").map { it.text() }.filter { it.isNotBlank() }
        val description =
            paragraphs.joinToString("\n\n").ifBlank {
                doc.selectFirst(".desc__text")?.text().orEmpty()
            }
        val altTitles =
            doc
                .select(".alt-titles__item")
                .eachText()
                .distinct()
                .filter { it != title }
        val state =
            doc
                .selectFirst(".meta-pill[class*=status--]")
                ?.classNames()
                ?.firstOrNull { it.startsWith("status--") }
                ?.removePrefix("status--")
        return SManga(
            url = "/title/$titleSlug",
            title = title,
            thumbnailUrl = doc.selectFirst("img.title-cover")?.attr("src")?.let { imageUrl(it, base) },
            description =
                listOfNotNull(
                    description.ifBlank { null },
                    altTitles.takeIf { it.isNotEmpty() }?.joinToString("\n", prefix = "Альтернативні назви:\n"),
                ).joinToString("\n\n").ifBlank { null },
            genres = doc.select(".tag-row .pill--genre, .tag-row .pill--tag").eachText().distinct(),
            status = status(state),
            initialized = true,
        )
    }

    fun chapterPage(body: String): ChapterPage = json.decodeFromString(body)

    fun chapter(
        titleSlug: String,
        item: ChapterItem,
    ): SChapter {
        // The web chapter widget uses the number (not the database ID), with '.' replaced by '-'.
        val number =
            try {
                BigDecimal(item.number.content).stripTrailingZeros().toPlainString()
            } catch (e: NumberFormatException) {
                throw IOException("Некоректний номер розділу UAManga.", e)
            }
        val path = "chapter-${number.replace('.', '-')}"
        if (!chapterSlug.matches(path)) throw IOException("Некоректний номер розділу UAManga.")
        return SChapter(
            url = "/title/$titleSlug/$path",
            name = item.name.ifBlank { "Розділ $number" },
            chapterNumber = number.toFloat(),
            dateUpload =
                try {
                    item.createdAt?.let { Instant.parse(it).toEpochMilli() } ?: 0
                } catch (_: DateTimeParseException) {
                    0
                },
        )
    }

    fun pages(
        body: String,
        chapterUrl: HttpUrl,
        base: HttpUrl,
    ): List<Page> {
        val images = json.decodeFromString<ReaderPageList>(body).pages.sortedBy { it.index }
        if (images.withIndex().any { (position, image) -> image.index != position + 1 }) {
            throw IOException("UAManga повернула неповний або повторений порядок сторінок.")
        }
        return imagePages(images.map { it.url }, chapterUrl, base)
    }

    fun pages(
        doc: Document,
        chapterUrl: HttpUrl,
        base: HttpUrl,
    ): List<Page> {
        val payload =
            doc.selectFirst("script#reader-image-data[type=application/json]")?.data()
                ?: throw IOException("UAManga не повернула список сторінок цього розділу.")
        val decoded =
            json.decodeFromString<String>(payload).decodeBase64()?.utf8()
                ?: throw IOException("UAManga повернула пошкоджений список сторінок.")
        return imagePages(json.decodeFromString<List<ReaderImage>>(decoded).map { it.url }, chapterUrl, base)
    }

    private fun imagePages(
        images: List<String>,
        chapterUrl: HttpUrl,
        base: HttpUrl,
    ): List<Page> {
        if (images.isEmpty()) throw IOException("У цьому розділі UAManga немає доступних сторінок.")
        return images.mapIndexed { index, image ->
            val url =
                imageUrl(image, base)
                    ?: throw IOException("Некоректне посилання на сторінку ${index + 1} розділу UAManga.")
            Page(index, url = chapterUrl.toString(), imageUrl = url)
        }
    }

    fun taxonomy(doc: Document): JsonElement {
        val data =
            doc.selectFirst("script#catalog-data[type=application/json]")?.data()
                ?: throw IOException("UAManga не повернула жанри й теги.")
        return json.encodeToJsonElement(Taxonomy.serializer(), json.decodeFromString<Taxonomy>(data))
    }

    fun taxonomy(data: JsonElement): Taxonomy = json.decodeFromJsonElement(Taxonomy.serializer(), data)

    private fun imageUrl(
        value: String,
        base: HttpUrl,
    ): String? {
        if (value.isBlank()) return null
        val url =
            (value.toHttpUrlOrNull() ?: base.resolve(value))
                ?.takeIf { it.isHttps && it.port == 443 && (it.host == base.host || it.host == "a.uamanga.com") }
                ?.takeIf { it.username.isEmpty() && it.password.isEmpty() }
        return url?.toString()
    }

    private fun status(value: String?): SManga.Status = when (value) {
        "ongoing" -> SManga.Status.ONGOING
        "completed" -> SManga.Status.COMPLETED
        "hiatus" -> SManga.Status.ON_HIATUS
        "cancelled" -> SManga.Status.CANCELLED
        else -> SManga.Status.UNKNOWN
    }
}

@Serializable
private data class CatalogPage(
    val items: List<CatalogItem>,
    val next: Int? = null,
)

@Serializable
private data class CatalogItem(
    val slug: String,
    val name: String,
    val cover: String? = null,
    val status: String? = null,
)

@Serializable
internal data class ChapterPage(
    val items: List<ChapterItem>,
    val page: Int,
    val pages: Int,
)

@Serializable
internal data class ChapterItem(
    val number: JsonPrimitive,
    val name: String = "",
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
private data class ReaderImage(
    val url: String,
)

@Serializable
internal data class Taxonomy(
    val genres: List<Choice>,
    val tags: List<Choice>,
)

@Serializable
internal data class Choice(
    val slug: String,
    @SerialName("name_uk") val label: String,
)

@Serializable
private data class TitleDetails(
    val slug: String,
    val name: String,
    @SerialName("name_en") val englishName: String? = null,
    val aliases: List<String> = emptyList(),
    val description: String? = null,
    val cover: String? = null,
    val status: String? = null,
    val year: Int? = null,
    val genres: List<Choice> = emptyList(),
    val tags: List<Choice> = emptyList(),
)

@Serializable
private data class ReaderPageList(
    val pages: List<IndexedImage>,
)

@Serializable
private data class IndexedImage(
    val index: Int,
    val url: String,
)
