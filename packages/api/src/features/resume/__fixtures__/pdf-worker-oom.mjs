// Test fixture: a worker that exhausts its memory limit.
const keep = [];
for (;;) keep.push(new Array(1_000_000).fill(Math.random()));
