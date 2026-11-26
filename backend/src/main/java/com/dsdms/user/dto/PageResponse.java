package com.dsdms.user.dto;

import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/** The page shape the front end reads: {content, totalElements, number, size}. */
public record PageResponse<T>(List<T> content, long totalElements, int number, int size) {

    public static <S, T> PageResponse<T> of(Page<S> page, Function<S, T> mapper) {
        return new PageResponse<>(page.getContent().stream().map(mapper).toList(), page.getTotalElements(),
                page.getNumber(), page.getSize());
    }
}
