package eu.kanade.tachiyomi.extension.uk.uamanga

import eu.kanade.tachiyomi.source.model.Filter
import eu.kanade.tachiyomi.source.model.FilterList
import okhttp3.HttpUrl

internal object UAMangaFilters {
    fun list(taxonomy: Taxonomy?) = FilterList(
        buildList {
            add(
                Order(
                    listOf(
                        Choice("", "За замовчуванням"),
                        Choice("title", "За назвою"),
                        Choice("popular", "За переглядами"),
                        Choice("trending", "Популярне зараз"),
                        Choice("newest", "Нещодавно додані"),
                        Choice("rating", "За рейтингом"),
                        Choice("updated", "Нещодавно оновлені"),
                    ),
                ),
            )
            add(
                ContentRating(
                    listOf(
                        Choice("safe", "Загальне"),
                        Choice("suggestive", "Спокусливе"),
                        Choice("erotica", "Еротичне"),
                        Choice("pornographic", "Доросле"),
                    ),
                ),
            )
            taxonomy?.let {
                add(Group("Жанри", "genre", it.genres))
                add(Group("Теги", "tag", it.tags))
            }
            add(
                Group(
                    "Типи",
                    "type",
                    listOf(Choice("manga", "Манґа"), Choice("manhwa", "Манхва"), Choice("manhua", "Маньхва"), Choice("oel", "OEL")),
                ),
            )
            add(
                Group(
                    "Статуси публікації",
                    "status",
                    listOf(
                        Choice("ongoing", "Онґоїнґ"),
                        Choice("completed", "Завершено"),
                        Choice("hiatus", "Перерва"),
                        Choice("cancelled", "Скасовано"),
                    ),
                ),
            )
        },
    )

    fun catalogUrl(
        base: HttpUrl,
        page: Int,
        query: String = "",
        sort: String? = null,
        filters: FilterList = FilterList(),
    ): HttpUrl = base
        .newBuilder()
        .addPathSegments("api/catalog")
        .apply {
            addQueryParameter("page", page.toString())
            query.trim().takeIf { it.isNotEmpty() }?.let { addQueryParameter("q", it) }
            val order = sort ?: filters.filterIsInstance<Order>().firstOrNull()?.selected
            order?.let { addQueryParameter("sort", it) }
            filters.filterIsInstance<ContentRating>().firstOrNull()?.state?.forEach { rating ->
                if (rating.state) addQueryParameter("content_rating", rating.slug)
            }
            filters.filterIsInstance<Group>().forEach { group ->
                group.state.forEach { filter ->
                    when {
                        filter.isIncluded() -> addQueryParameter(group.key, filter.slug)
                        filter.isExcluded() -> addQueryParameter("exclude_${group.key}", filter.slug)
                    }
                }
            }
        }.build()

    internal class ContentRating(
        choices: List<Choice>,
    ) : Filter.Group<Rating>("Рейтинг вмісту", choices.map { Rating(it.label, it.slug) })

    internal class Rating(
        name: String,
        val slug: String,
    ) : Filter.CheckBox(name)

    internal class Order(
        private val choices: List<Choice>,
    ) : Filter.Select<String>("Сортування", choices.map { it.label }.toTypedArray()) {
        val selected get() = choices.getOrNull(state)?.slug?.ifEmpty { null }
    }

    internal class Group(
        name: String,
        val key: String,
        choices: List<Choice>,
    ) : Filter.Group<Value>(name, choices.distinctBy { it.slug }.map { Value(it.label, it.slug) })

    internal class Value(
        name: String,
        val slug: String,
    ) : Filter.TriState(name)
}
