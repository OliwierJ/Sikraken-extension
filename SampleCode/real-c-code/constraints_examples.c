/*
 * test_conditions.c: examples of Sikraken test conditions.
 *
 *   require  what must hold on entry to the function
 *   ensure   what should hold when it returns ("result" is the return value)
 *   assume   restrict the search at a given line:  <line>: <expression>
 *   check    what should hold at a given line:     <line>: <expression>
 *
 * Put annotations directly above the function. Only blank lines may come in
 * between: an ordinary comment there hides the annotations above it.
 * Line numbers for assume/check refer to this file, so update them after edits.
 */

#include <stddef.h>

/* 1. One precondition */
///sik require 'balance > 0'
int can_withdraw(int balance, int amount)
{
    if (amount <= 0) return 0;
    if (amount > balance) return 0;
    return 1;
}

/* 2. Several preconditions, on separate lines */
///sik require 'low >= 0'
///sik require 'high <= 100'
///sik require 'low < high'
int in_band(int value, int low, int high)
{
    if (value < low) return -1;
    if (value > high) return 1;
    return 0;
}

/* 3. Several preconditions on one line, separated by semicolons */
///sik require 'hours >= 0; hours <= 23; minutes >= 0; minutes <= 59'
int to_minutes(int hours, int minutes)
{
    return hours * 60 + minutes;
}

/* 4. A postcondition that holds */
///sik require 'x > -1000; x < 1000'
///sik ensure 'result >= 0'
int absolute(int x)
{
    if (x < 0) return -x;
    return x;
}

/* 5. A postcondition that is deliberately false: fails when a > b */
///sik ensure 'result >= a'
int smaller(int a, int b)
{
    return a < b ? a : b;
}

/* 6. Length of the memory behind a pointer */
///sik require 'buf != NULL; size > 0; size <= 5'
///sik require 'length(buf) >= size'
///sik ensure 'result >= 0; result <= size'
int count_zeros(const int *buf, int size)
{
    int count = 0;
    for (int i = 0; i < size; i++) {
        if (buf[i] == 0) count++;
    }
    return count;
}

/* 7. assume: from this line on, only explore speeds above 100 */
///sik assume '77: speed > 100'
int fine(int speed, int school_zone)
{
    if (speed <= 50) return 0;
    if (school_zone) return 200;
    return 80;
}

/* 8. check that holds: the value has been clamped by this line */
///sik check 87: percent >= 0 && percent <= 100
int set_fan(int percent)
{
    if (percent < 0) percent = 0;
    if (percent > 100) percent = 100;
    return percent * 255 / 100;
}

/* 9. check that is deliberately false: index == 4 slips through */
///sik check 96: index < 4
int read_slot(int index)
{
    static const int slots[4] = { 10, 20, 30, 40 };
    if (index < 0 || index > 4) return -1;
    return index < 4 ? slots[index] : slots[0];
}

/* 10. All four together */
///sik require 'total >= 0; total <= 10000'
///sik assume '107: member == 1'
///sik check 110: discount <= total
///sik ensure 'result >= 0; result <= total'
int final_price(int total, int member)
{
    int discount = 0;
    if (total > 100) discount = 10;
    if (member) discount += 5;
    if (discount > total) discount = total;
    return total - discount;
}