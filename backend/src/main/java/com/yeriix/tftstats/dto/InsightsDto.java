package com.yeriix.tftstats.dto;

import java.util.List;

public record InsightsDto(
        List<Integer> distribution,
        List<Integer> recentForm,
        List<Integer> trend,
        List<UsageDto> topUnits,
        List<UsageDto> topTraits) {
}