package org.example.dto;

/** Grouped query result: total count and how many belong to upcoming functions. */
public record TotalAndUpcoming(long total, long upcoming) {
}
