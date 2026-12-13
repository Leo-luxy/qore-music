package com.ljyh.mei.utils.lyric

import com.mocharealm.accompanist.lyrics.core.model.SyncedLyrics
import com.mocharealm.accompanist.lyrics.core.model.karaoke.KaraokeAlignment
import com.mocharealm.accompanist.lyrics.core.model.karaoke.KaraokeLine
import com.mocharealm.accompanist.lyrics.core.model.karaoke.KaraokeSyllable
import com.mocharealm.accompanist.lyrics.core.parser.ILyricsParser

object QRCParser : ILyricsParser {

    // QRC 行正则：[起始毫秒,持续毫秒]后续内容
    private val QRC_LINE_REGEX = Regex("""^\[(\d+),(\d+)\](.*)$""")
    // QRC 字词时间戳正则：(起始毫秒,持续毫秒) —— 允许文本中出现字面括号，如 (20 30 45%)
    private val QRC_TIMESTAMP_REGEX = Regex("""\((\d+),(\d+)\)""")
    private val BG_LINE_REGEX = Regex("""^\[bg:(.*)\](.*)$""")
    private val translationLineRegex = "\\[(\\d{2}):(\\d{2})[.:](\\d{2,3})\\].*".toRegex()

    /**
     * 【推荐使用】解析 QRC 主歌词并合并可选的 LRC 翻译。
     *
     * @param qrcLyrics QRC 格式的主歌词文本。
     * @param translationLrc 可选的 LRC 格式的翻译文本。
     * @return 包含合并后歌词的 SyncedLyrics 对象。
     */
    fun parse(qrcLyrics: String, translationLrc: String?): SyncedLyrics {
        val headerOffsetMs = extractLyricHeaderOffsetMs(qrcLyrics)
        val karaokeLines = parseInternal(qrcLyrics.lineSequence()).applyHeaderOffset(headerOffsetMs)
        val mergedLines = TranslationHelper.merge(karaokeLines, translationLrc)
        return SyncedLyrics(lines = mergedLines)
    }

    override fun canParse(content: String): Boolean {
        // QRC 特征：行首是 [数字,数字]，且包含 文本(数字,数字) 的结构
        val lineTimeRegex = """^\[\d+,\d+\]""".toRegex()
        val wordTimeRegex = """.+\(\d+,\d+\)""".toRegex()

        return content.lineSequence()
            .map { it.trim() }
            .any { line ->
                lineTimeRegex.containsMatchIn(line) && wordTimeRegex.containsMatchIn(line)
            }
    }

    /**
     * 【接口实现】解析一个混合了 QRC 和 LRC 翻译的字符串列表。
     * 不推荐直接调用，除非您必须使用 ILyricsParser 接口。
     */
    override fun parse(lines: List<String>): SyncedLyrics {
        // 智能分离主歌词行和翻译行
        val offsetLine = extractLyricHeaderOffsetMs(lines).takeIf { it != 0 }?.let { "[offset:$it]" }
        val mainLyricsLines = buildList {
            offsetLine?.let(::add)
            lines.forEach { line ->
                val trimmed = line.trim()
                if (QRC_LINE_REGEX.matches(trimmed) || trimmed.startsWith("[bg:")) {
                    add(line)
                }
            }
        }
        val translationLines = buildList {
            val transCandidates = lines.filter { translationLineRegex.matches(it.trim()) }
            if (transCandidates.isNotEmpty() && offsetLine != null) add(offsetLine)
            addAll(transCandidates)
        }

        return parse(
            qrcLyrics = mainLyricsLines.joinToString("\n"),
            translationLrc = translationLines.joinToString("\n").ifBlank { null }
        )
    }

    /**
     * 【接口实现】解析混合字符串。
     * 不推荐直接调用，除非您必须使用 ILyricsParser 接口。
     */
    override fun parse(content: String): SyncedLyrics {
        return parse(content.lines())
    }

    private fun parseInternal(rawLinesSequence: Sequence<String>): List<KaraokeLine> {
        val resultLines = mutableListOf<KaraokeLine>()

        var currentRoleState = KaraokeAlignment.Start
        var lastLineStartTime = -1

        for (raw in rawLinesSequence) {
            val line = raw.trim()
            if (line.isEmpty()) continue

            // 参考Kugou：处理背景音行
            if (line.startsWith("[bg:")) {
                parseBackgroundLine(line)?.let { bgLine ->
                    if (resultLines.isNotEmpty()) {
                        val last = resultLines.last()
                        if (last is KaraokeLine.MainKaraokeLine) {
                            resultLines[resultLines.size - 1] = last.copy(
                                accompanimentLines = (last.accompanimentLines
                                    ?: emptyList()) + bgLine
                            )
                        } else {
                            resultLines.add(bgLine)
                        }
                    } else {
                        resultLines.add(bgLine)
                    }
                }
                continue
            }

            val match = QRC_LINE_REGEX.find(line) ?: continue

            val lineStart = match.groupValues[1].toInt()
            val contentPart = match.groupValues[3]
            val rawSyllables = parseSyllablesAndMergeColons(contentPart, lineStart)

            // 参考Kugou：判断对唱角色（主/副）
            val (alignment, finalSyllables, nextState) = determineRole(
                rawSyllables,
                currentRoleState
            )
            currentRoleState = nextState

            if (finalSyllables.isNotEmpty()) {
                resultLines.add(
                    KaraokeLine.MainKaraokeLine(
                        syllables = finalSyllables,
                        translation = null, // 翻译统一在外层处理
                        alignment = alignment,
                        start = finalSyllables.minOf { it.start },
                        end = finalSyllables.maxOf { it.end }
                    )
                )
            }
        }

        return resultLines.sortedBy { it.start }
    }

    private fun parseBackgroundLine(line: String): KaraokeLine.AccompanimentKaraokeLine? {
        val m = BG_LINE_REGEX.find(line) ?: return null
        val content = m.groupValues[1] + m.groupValues[2]
        val syllables = parseSyllablesAndMergeColons(content, 0)
        if (syllables.isEmpty()) return null

        return KaraokeLine.AccompanimentKaraokeLine(
            syllables = syllables,
            translation = null,
            alignment = KaraokeAlignment.Unspecified,
            start = syllables.minOf { it.start },
            end = syllables.maxOf { it.end }
        )
    }

    /**
     * 针对 QRC 格式 (文本在时间标签前) 定制的解析方式：按时间戳扫描提取 Token，
     * 保留字面括号并合并零时长独立括号与冒号，同时准确识别绝对/相对时间戳。
     */
    private fun parseSyllablesAndMergeColons(
        content: String,
        baseStartTime: Int
    ): List<KaraokeSyllable> {
        data class TempToken(val offset: Int, val duration: Int, val text: String)

        val tokens = mutableListOf<TempToken>()
        var cursor = 0

        for (m in QRC_TIMESTAMP_REGEX.findAll(content)) {
            val text = content.substring(cursor, m.range.first)
            val offset = m.groupValues[1].toIntOrNull() ?: 0
            val duration = m.groupValues[2].toIntOrNull() ?: 0
            cursor = m.range.last + 1

            if (text.isNotEmpty()) {
                tokens.add(TempToken(offset, duration, text))
            }
        }
        if (cursor < content.length && tokens.isNotEmpty()) {
            val trailing = content.substring(cursor)
            val last = tokens.last()
            tokens[tokens.lastIndex] = last.copy(text = last.text + trailing)
        }

        if (tokens.isEmpty()) return emptyList()

        val firstOffset = tokens[0].offset
        val useAbsoluteTime = baseStartTime <= 0 ||
            firstOffset >= baseStartTime - minOf(baseStartTime / 2, 2_000)

        val mergedSyllables = mutableListOf<KaraokeSyllable>()
        var pendingOpenPrefix = ""
        var pendingOpenStart = Int.MAX_VALUE
        var pendingOpenEnd = Int.MIN_VALUE

        for (index in tokens.indices) {
            val current = tokens[index]
            val startTime = if (useAbsoluteTime) current.offset else baseStartTime + current.offset
            val endTime = startTime + current.duration

            if ((current.text == "(" || current.text == "（") && current.duration == 0 && index < tokens.lastIndex) {
                pendingOpenPrefix += current.text
                pendingOpenStart = minOf(pendingOpenStart, startTime)
                pendingOpenEnd = maxOf(pendingOpenEnd, endTime)
                continue
            }

            val tokenText = if (pendingOpenPrefix.isNotEmpty()) {
                val combined = pendingOpenPrefix + current.text
                pendingOpenPrefix = ""
                combined
            } else {
                current.text
            }
            val tokenStart = if (pendingOpenStart != Int.MAX_VALUE) {
                val minStart = minOf(pendingOpenStart, startTime)
                pendingOpenStart = Int.MAX_VALUE
                minStart
            } else {
                startTime
            }
            val tokenEnd = if (pendingOpenEnd != Int.MIN_VALUE) {
                val maxEnd = maxOf(pendingOpenEnd, endTime)
                pendingOpenEnd = Int.MIN_VALUE
                maxEnd
            } else {
                endTime
            }

            val isTrailingMarker = tokenText == "：" || tokenText == ":" ||
                ((tokenText == ")" || tokenText == "）") && current.duration == 0)

            if (isTrailingMarker && mergedSyllables.isNotEmpty()) {
                val prev = mergedSyllables.last()
                mergedSyllables[mergedSyllables.lastIndex] = KaraokeSyllable(
                    content = prev.content + tokenText,
                    start = minOf(prev.start, tokenStart),
                    end = maxOf(prev.end, tokenEnd),
                )
            } else {
                mergedSyllables.add(KaraokeSyllable(tokenText, tokenStart, tokenEnd))
            }
        }
        return mergedSyllables
    }

    /**
     * 参考Kugou：根据歌词首尾是否带有冒号(如 "男：" 或 "女：") 来自动切换对唱角色
     */
    private fun determineRole(
        syllables: List<KaraokeSyllable>,
        currentState: KaraokeAlignment
    ): Triple<KaraokeAlignment, List<KaraokeSyllable>, KaraokeAlignment> {
        if (syllables.isEmpty()) return Triple(KaraokeAlignment.Unspecified, syllables, currentState)

        val rawText = syllables.joinToString("") { it.content }
        val hasMarker = rawText.startsWith("：") || rawText.startsWith(":") ||
                rawText.endsWith("：") || rawText.endsWith(":")

        if (hasMarker) {
            val newState =
                if (currentState == KaraokeAlignment.Start) KaraokeAlignment.End else KaraokeAlignment.Start
            return Triple(newState, syllables, newState)
        }

        return Triple(currentState, syllables, currentState)
    }
}
