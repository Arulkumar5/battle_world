"""Live RAG evaluation script against Supabase pgvector using knowledge_base/evaluation_dataset.json."""

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.api.rag_routes import get_rag_deps


def main() -> None:
    eval_path = ROOT / "knowledge_base" / "evaluation_dataset.json"
    dataset = json.loads(eval_path.read_text(encoding="utf-8"))
    deps = get_rag_deps()

    cases = dataset["questions"]
    hit_at_1 = 0
    hit_at_4 = 0
    mrr_sum = 0.0
    positive_cases = 0
    negative_pass = 0
    negative_total = 0
    results = []

    for case in cases:
        q = case["question"]
        expected_ids = case["expected_structure_ids"]
        ret = deps.retriever.retrieve(q, top_k=4, min_score=0.45)
        returned_ids = [s.structure_id for s in ret.structures]
        top_sim = ret.chunks[0].similarity_score if ret.chunks else 0.0

        if not expected_ids:
            negative_total += 1
            passed = len(ret.chunks) == 0 or top_sim < 0.62
            if passed:
                negative_pass += 1
            results.append({"id": case["id"], "type": "negative", "top_sim": top_sim, "passed": passed})
            print(f"[{case['id']}] NEGATIVE top_sim={top_sim:.4f} chunks={len(ret.chunks)} -> {'PASS' if passed else 'WARN'}")
        else:
            positive_cases += 1
            target = expected_ids[0]
            rank = returned_ids.index(target) + 1 if target in returned_ids else None
            if rank == 1:
                hit_at_1 += 1
            if rank is not None and rank <= 4:
                hit_at_4 += 1
                mrr_sum += 1.0 / rank
            results.append(
                {
                    "id": case["id"],
                    "type": "positive",
                    "expected": target,
                    "returned": returned_ids,
                    "rank": rank,
                    "top_sim": top_sim,
                }
            )
            print(f"[{case['id']}] expected={target} rank={rank} top_sim={top_sim:.4f} returned={returned_ids}")

    summary = {
        "positive_cases": positive_cases,
        "hit_at_1": round(hit_at_1 / max(1, positive_cases), 3),
        "hit_at_4": round(hit_at_4 / max(1, positive_cases), 3),
        "mrr": round(mrr_sum / max(1, positive_cases), 3),
        "negative_rejection_rate": round(negative_pass / max(1, negative_total), 3),
        "results": results,
    }
    report_path = ROOT / "docs" / "evaluation_report.json"
    report_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"\nSUMMARY: Hit@1={summary['hit_at_1']} | Hit@4={summary['hit_at_4']} | MRR={summary['mrr']} | NegReject={summary['negative_rejection_rate']}")
    print(f"Saved report -> {report_path}")


if __name__ == "__main__":
    main()
