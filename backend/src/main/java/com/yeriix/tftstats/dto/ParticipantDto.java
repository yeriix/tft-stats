package com.yeriix.tftstats.dto;

import java.util.List;

public record ParticipantDto(
        int placement,
        int level,
        boolean you,
        String gameName,
        String tagLine,
        List<TraitDto> traits,
        List<UnitDto> units) {
}