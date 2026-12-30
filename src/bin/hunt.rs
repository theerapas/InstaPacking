//! One deterministic job per line. The local coordinator owns checkpoints.
use std::io::{self, BufRead, Write};
fn main() {
    for line in io::stdin().lock().lines().map_while(Result::ok) {
        let mut parts = line.split_whitespace();
        let n: usize = parts.next().unwrap().parse().unwrap();
        let seed: u32 = parts.next().unwrap().parse().unwrap();
        assert!((1..=300).contains(&n));
        println!("{:?}", packing::research::search(n, seed));
        io::stdout().flush().unwrap();
    }
}
