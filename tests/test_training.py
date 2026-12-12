from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training"))
import train_model as training


class TrainingHelpersTest(unittest.TestCase):
    def test_ptbr_decimals_keep_quality_scale(self):
        self.assertEqual(training.decimal_br("1,787"), 1.787)
        self.assertEqual(training.decimal_br("1.787"), 1.787)
        self.assertEqual(training.decimal_br("3,570"), 3.570)

    def test_sample_weights_equalize_repeat_buyer_within_species(self):
        rows = [
            {"species": "A", "_buyer": "repeat"},
            {"species": "A", "_buyer": "repeat"},
            {"species": "A", "_buyer": "repeat"},
            {"species": "A", "_buyer": "single"},
        ]
        weights = training.sample_weights(rows)
        self.assertEqual(round(sum(weights[:3]), 8), round(sum(weights[3:]), 8))

    def test_private_keys_are_dropped_from_published_sales(self):
        row = {"species": "Furious Scizor", "price": 23000000,
               "_buyer": "private marker", "seller": "private marker"}
        safe = training.public_rows([row])[0]
        self.assertEqual(safe, {"species": "Furious Scizor", "price": 23000000})
        # The seller column is never admitted by clean_rows; there is no serialization path for it.
        clean = training.public_rows([{"species": "A", "price": 1, "_buyer": "private"}])[0]
        self.assertNotIn("_buyer", clean)


if __name__ == "__main__":
    unittest.main()
