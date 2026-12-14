package eu.kanade.tachiyomi.extension.uk.uamanga

import eu.kanade.tachiyomi.source.model.FilterList
import keiyoushi.annotation.Source
import keiyoushi.network.Fetch
import keiyoushi.network.fetch
import keiyoushi.network.get
import keiyoushi.network.rateLimit
import keiyoushi.source.KeiSource
import keiyoushi.source.model.MangasPage
import keiyoushi.source.model.Page
import keiyoushi.source.model.SChapter
import keiyoushi.source.model.SManga
import keiyoushi.source.model.SMangaUpdate
import keiyoushi.utils.asJsoup
import kotlinx.serialization.json.JsonElement
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException

@Source
abstract class UAManga : KeiSource() {
    private val base get() = baseUrl.toHttpUrl()
    private val catalogPage get() = base.newBuilder().addPathSegment("catalog").build()

    override fun OkHttpClient.Builder.configureClient(): OkHttpClient.Builder {
        val host = base.host
        return rateLimit(4) { it.host == host && it.encodedPath.startsWith("/api/") }
    }

    override suspend fun getPopularMangaList(page: Int): MangasPage =
        fetchCatalog(UAMangaFilters.catalogUrl(base, page, sort = "popular"), page)

    override suspend fun getLatestMangaList(page: Int): MangasPage =
        fetchCatalog(UAMangaFilters.catalogUrl(base, page, sort = "updated"), page)

    override suspend fun getSearchMangaList(
        page: Int,
        query: String,
        filters: FilterList,
    ): MangasPage = fetchCatalog(UAMangaFilters.catalogUrl(base, page, query, filters = filters), page)

    private suspend fun fetchCatalog(
        url: HttpUrl,
        page: Int,
    ): MangasPage = client.get(url, Fetch.XHR.from(catalogPage)).use { UAMangaData.catalog(it.body.string(), page, base) }

    override val supportsFilterFetching get() = true

    override suspend fun fetchFilterData(): JsonElement = client.get(catalogPage, Fetch.DOCUMENT).use { UAMangaData.taxonomy(it.asJsoup()) }

    override fun getFilterList(data: JsonElement?): FilterList = UAMangaFilters.list(data?.let(UAMangaData::taxonomy))

    override suspend fun getMangaByUrl(url: HttpUrl): SManga? = UAMangaData.titleSlug(url, base)?.let { details(it) }

    override suspend fun getMangaUpdate(
        manga: SManga,
        chapters: List<SChapter>,
        fetchDetails: Boolean,
        fetchChapters: Boolean,
    ): SMangaUpdate {
        val slug =
            base.resolve(manga.url)?.let { UAMangaData.titleSlug(it, base) }
                ?: throw IOException("Некоректне посилання на тайтл UAManga.")
        return SMangaUpdate(
            manga = { if (fetchDetails) details(slug) else manga },
            chapters = { if (fetchChapters) fetchTitleChapters(slug) else chapters },
        )
    }

    private fun titleApi(slug: String): HttpUrl.Builder = base.newBuilder().addPathSegments("api/titles").addPathSegment(slug)

    private suspend fun details(slug: String): SManga {
        val page =
            base
                .newBuilder()
                .addPathSegment("title")
                .addPathSegment(slug)
                .build()
        val json = apiOrNull(titleApi(slug).build(), page)
        return if (json != null) {
            UAMangaData.details(json, slug, base)
        } else {
            client.get(page, Fetch.DOCUMENT).use { UAMangaData.details(it.asJsoup(), slug, base) }
        }
    }

    private suspend fun apiOrNull(
        url: HttpUrl,
        referer: HttpUrl,
    ): String? = client.get(url, Fetch.XHR.from(referer), ensureSuccess = false).use { response ->
        when {
            response.isSuccessful -> response.body.string()
            response.code in setOf(404, 405) -> null
            else -> throw IOException("UAManga повернула HTTP ${response.code}.")
        }
    }

    private suspend fun fetchTitleChapters(slug: String): List<SChapter> {
        val endpoint =
            titleApi(slug)
                .addPathSegment("chapters")
                .addQueryParameter("sort", "desc")
                .addQueryParameter("perpage", "100")
                .build()
        val titleUrl = "$baseUrl/title/$slug"
        val result = linkedMapOf<String, SChapter>()
        var page = 1
        var end = 1
        do {
            val url = endpoint.newBuilder().addQueryParameter("page", page.toString()).build()
            val data = client.get(url, Fetch.XHR.from(titleUrl)).use { UAMangaData.chapterPage(it.body.string()) }
            if (data.page != page || data.pages !in 0..MAX_CHAPTER_REQUESTS || (data.pages > page && data.items.isEmpty())) {
                throw IOException("UAManga повернула некоректну пагінацію розділів.")
            }
            val size = result.size
            for (item in data.items) {
                val chapter = UAMangaData.chapter(slug, item)
                result.putIfAbsent(chapter.url, chapter)
            }
            if (page > 1 && result.size == size) throw IOException("UAManga повторила сторінку списку розділів.")
            end = if (page == 1) data.pages else minOf(end, data.pages)
        } while (++page <= end)
        return result.values.sortedByDescending { it.chapterNumber }
    }

    override suspend fun getPageList(chapter: SChapter): List<Page> {
        val url =
            base.resolve(chapter.url)
                ?: throw IOException("Некоректне посилання на розділ UAManga.")
        val slug =
            UAMangaData.titleSlug(url, base)
                ?: throw IOException("Некоректне посилання на розділ UAManga.")
        val chapterPath =
            url.pathSegments.dropLastWhile(String::isEmpty).getOrNull(2)
                ?: throw IOException("У посиланні UAManga немає номера розділу.")
        val number = chapterPath.removePrefix("chapter-").replace('-', '.')
        val endpoint = titleApi(slug).addPathSegment("chapters").addPathSegment(number).build()
        val json = apiOrNull(endpoint, url)
        return if (json != null) {
            UAMangaData.pages(json, url, base)
        } else {
            client.get(url, Fetch.DOCUMENT).use { UAMangaData.pages(it.asJsoup(), url, base) }
        }
    }

    override fun getImageRequest(page: Page): Request = Request
        .Builder()
        .url(page.imageUrl!!)
        .headers(headers)
        .fetch(Fetch.IMAGE.from(page.url))
        .build()

    companion object {
        private const val MAX_CHAPTER_REQUESTS = 200
    }
}
