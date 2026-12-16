package com.yeriix.tftstats.service;

import com.yeriix.tftstats.dto.InsightsDto;
import com.yeriix.tftstats.dto.MatchSummaryDto;
import com.yeriix.tftstats.dto.TraitDto;
import com.yeriix.tftstats.dto.UnitDto;
import com.yeriix.tftstats.dto.UsageDto;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Builds the player insights: placement distribution, recent form, trend and most played units and traits. */
public final class InsightsCalculator {

    private static final Set<String> COUNTED_MODES = Set.of("Ranked", "Normal", "Hyper Roll");
    private static final int FORM_SIZE = 10;
    private static final int TREND_SIZE = 20;
    private static final int TOP_SIZE = 6;

    private InsightsCalculator() {
    }

    /** Expects the matches sorted from newest to oldest. */
    public static InsightsDto compute(List<MatchSummaryDto> matches) {
        List<MatchSummaryDto> counted = matches.stream()
                .filter(match -> COUNTED_MODES.contains(match.queue()))
                .toList();

        int[] distribution = new int[8];
        for (MatchSummaryDto match : counted) {
            int placement = match.player().placement();
            if (placement >= 1 && placement <= 8) {
                distribution[placement - 1]++;
            }
        }

        List<Integer> recentForm = counted.stream()
                .limit(FORM_SIZE)
                .map(match -> match.player().placement())
                .toList();

        // Oldest first, so the chart reads from left to right in time
        List<Integer> trend = new ArrayList<>(counted.stream()
                .limit(TREND_SIZE)
                .map(match -> match.player().placement())
                .toList());
        Collections.reverse(trend);

        return new InsightsDto(
                Arrays.stream(distribution).boxed().toList(),
                recentForm,
                trend,
                topUnits(counted),
                topTraits(counted));
    }

    // Grouped by display name, so a champion keeps its stats across sets
    private static List<UsageDto> topUnits(List<MatchSummaryDto> matches) {
        Map<String, Usage> usage = new LinkedHashMap<>();
        for (MatchSummaryDto match : matches) {
            int placement = match.player().placement();
            Set<String> seen = new HashSet<>();
            for (UnitDto unit : match.player().units()) {
                if (seen.add(unit.name())) {
                    usage.computeIfAbsent(unit.name(), name -> new Usage(name, unit.icon(), unit.cost()))
                            .add(placement);
                }
            }
        }
        return top(usage);
    }

    private static List<UsageDto> topTraits(List<MatchSummaryDto> matches) {
        Map<String, Usage> usage = new LinkedHashMap<>();
        for (MatchSummaryDto match : matches) {
            int placement = match.player().placement();
            Set<String> seen = new HashSet<>();
            for (TraitDto trait : match.player().traits()) {
                if (seen.add(trait.name())) {
                    usage.computeIfAbsent(trait.name(), name -> new Usage(name, trait.icon(), 0))
                            .add(placement);
                }
            }
        }
        return top(usage);
    }

    private static List<UsageDto> top(Map<String, Usage> usage) {
        return usage.values().stream()
                .sorted(Comparator.comparingInt((Usage u) -> u.games).reversed()
                        .thenComparingDouble(u -> (double) u.placementSum / u.games))
                .limit(TOP_SIZE)
                .map(Usage::toDto)
                .toList();
    }

    private static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    private static final class Usage {
        private final String name;
        private final String icon;
        private final int cost;
        private int games;
        private int placementSum;
        private int top4;

        private Usage(String name, String icon, int cost) {
            this.name = name;
            this.icon = icon;
            this.cost = cost;
        }

        private void add(int placement) {
            games++;
            placementSum += placement;
            if (placement <= 4) {
                top4++;
            }
        }

        private UsageDto toDto() {
            return new UsageDto(
                    name,
                    icon,
                    cost,
                    games,
                    round1((double) placementSum / games),
                    round1(top4 * 100.0 / games));
        }
    }
}