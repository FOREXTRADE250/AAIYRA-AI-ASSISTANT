package com.sudhanshu.aaiyra.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject

data class MarketQuote(
    val symbol: String,
    val name: String,
    val priceUsd: Double,
    val priceInr: Double,
    val change24h: Double,
    val rsi14: Double?,
    val trend: String,
    val isLive: Boolean,
    val source: String
)

class MarketDataManager(private val baseServerUrl: () -> String) {
    private val client = OkHttpClient()

    suspend fun fetchLiveMarkets(): Result<List<MarketQuote>> = withContext(Dispatchers.IO) {
        try {
            val url = "${baseServerUrl().trimEnd('/')}/api/market"
            val req = Request.Builder().url(url).get().build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    return@withContext Result.failure(Exception("HTTP ${resp.code}"))
                }
                val body = resp.body?.string() ?: return@withContext Result.failure(Exception("Empty response"))
                val json = JSONObject(body)
                val arr = json.optJSONArray("coins") ?: return@withContext Result.success(emptyList())
                val quotes = buildList {
                    for (i in 0 until arr.length()) {
                        val o = arr.getJSONObject(i)
                        add(
                            MarketQuote(
                                symbol = o.getString("symbol"),
                                name = o.getString("name"),
                                priceUsd = o.getDouble("priceUsd"),
                                priceInr = o.getDouble("priceInr"),
                                change24h = o.getDouble("change24h"),
                                rsi14 = if (o.isNull("rsi14")) null else o.getDouble("rsi14"),
                                trend = o.optString("trend", "Consolidating"),
                                isLive = o.optBoolean("isLive", true),
                                source = o.optString("source", "Backend Market Feed")
                            )
                        )
                    }
                }
                Result.success(quotes)
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}

class ConversationManager {
    private val turns = mutableListOf<Pair<String, String>>()

    fun addTurn(speaker: String, text: String) {
        if (text.isBlank()) return
        turns.add(speaker to text.trim())
        if (turns.size > 40) turns.removeAt(0)
    }

    fun recent(): List<Pair<String, String>> = turns.toList()
    fun clear() = turns.clear()
}
