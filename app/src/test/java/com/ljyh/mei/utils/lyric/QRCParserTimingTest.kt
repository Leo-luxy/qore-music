package com.ljyh.mei.utils.lyric

import com.mocharealm.accompanist.lyrics.core.model.karaoke.KaraokeLine
import org.junit.Assert.assertEquals
import org.junit.Test

class QRCParserTimingTest {
    @Test
    fun reversedWordTimesUseTheFullLineRangeWithoutReorderingText() {
        val line = parseLine("[1000,1000]First(1800,200)Last(1000,100)")

        assertEquals(1000, line.start)
        assertEquals(2000, line.end)
        assertEquals(listOf("First", "Last"), line.syllables.map { it.content })
        assertEquals(listOf(1800, 1000), line.syllables.map { it.start })
    }

    @Test
    fun overlappingWordsDoNotTruncateTheLineAtTheLastWord() {
        val line = parseLine("[1000,3000]First(1000,3000)Last(2200,100)")

        assertEquals(1000, line.start)
        assertEquals(4000, line.end)
    }

    @Test
    fun reversedBackgroundWordTimesUseTheFullAccompanimentRange() {
        val line = parseLine(
            "[1000,1000]Main(1000,1000)\n[bg:First(1800,200)Last(1000,100)]"
        )
        val background = line.accompanimentLines!!.single()

        assertEquals(1000, background.start)
        assertEquals(2000, background.end)
        assertEquals(listOf("First", "Last"), background.syllables.map { it.content })
    }

    @Test
    fun reversedColonTimingKeepsBothTokensWithinTheMergedSyllable() {
        val line = parseLine("[1000,1000]Singer(1800,200):(1000,100)")
        val syllable = line.syllables.single()

        assertEquals("Singer:", syllable.content)
        assertEquals(1000, syllable.start)
        assertEquals(2000, syllable.end)
    }

    @Test
    fun colonMergeDoesNotTruncateAnOverlappingWord() {
        val line = parseLine("[1000,3000]Singer(1000,3000):(1800,100)")

        assertEquals(1000, line.start)
        assertEquals(4000, line.end)
    }

    @Test
    fun orderedRelativeWordTimesAndTranslationRemainUnchanged() {
        val line = QRCParser.parse(
            "[1000,1000]First(0,400)Last(400,600)",
            "[00:01.00]Translation",
        ).lines.single() as KaraokeLine.MainKaraokeLine

        assertEquals(1000, line.start)
        assertEquals(2000, line.end)
        assertEquals("Translation", line.translation)
        assertEquals(listOf(1000, 1400), line.syllables.map { it.start })
    }

    @Test
    fun literalParenthesesInQrcLyricsArePreservedWithoutTruncation() {
        val embeddedParen = parseLine(
            "[75000,1500](20 (75000,500)30 (75500,500)45%)(76000,500)",
        )
        assertEquals("(20 30 45%)", embeddedParen.syllables.joinToString("") { it.content })
        assertEquals(75_000, embeddedParen.start)
        assertEquals(76_500, embeddedParen.end)

        val zeroDurationParen = parseLine(
            "[75000,1500]((75000,0)20 (75000,500)30 (75500,500)45%(76000,500))(76500,0)",
        )
        assertEquals("(20 30 45%)", zeroDurationParen.syllables.joinToString("") { it.content })
        assertEquals(75_000, zeroDurationParen.start)
        assertEquals(76_500, zeroDurationParen.end)

        val trailingUnmarkedParen = parseLine(
            "[75000,1500](20 (75000,500)30 (75500,500)45%(76000,500))",
        )
        assertEquals("(20 30 45%)", trailingUnmarkedParen.syllables.joinToString("") { it.content })
    }

    @Test
    fun parallelLinesWithEqualOrSlightlyEarlierWordTimesStayAbsolute() {
        val lines = QRCParser.parse(
            """
            [10000,4000]First(10000,2000) line(12000,2000)
            [10000,3000]Parallel(9850,1500) line(11350,1650)
            """.trimIndent(),
            null,
        ).lines.filterIsInstance<KaraokeLine.MainKaraokeLine>()

        assertEquals(2, lines.size)
        assertEquals(9_850, lines[0].start)
        assertEquals(10_000, lines[1].start)
        assertEquals(13_000, lines[0].end)
        assertEquals(14_000, lines[1].end)
    }

    @Test
    fun backgroundLinesWithParenthesesPreserveFullSmallLyricText() {
        val line = parseLine(
            "[1000,2000]Main(1000,2000)\n[bg:(backing (1200,400)vocal)(1600,400)]"
        )
        val background = line.accompanimentLines!!.single()

        assertEquals("(backing vocal)", background.syllables.joinToString("") { it.content })
        assertEquals(1_200, background.start)
        assertEquals(2_000, background.end)
    }

    private fun parseLine(content: String) =
        QRCParser.parse(content, null).lines.single() as KaraokeLine.MainKaraokeLine
}
