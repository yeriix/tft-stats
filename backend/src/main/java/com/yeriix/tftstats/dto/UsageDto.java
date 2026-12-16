package com.yeriix.tftstats.dto;

public record UsageDto(
        String name,
        String icon,
        int cost,
        int games,
        double averagePlacement,
        double top4Rate) {
}