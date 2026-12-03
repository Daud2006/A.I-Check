<?php

namespace App\Jobs;

use App\Exceptions\ImageClassificationException;
use App\Models\ImageAnalysis;
use App\Models\UsageRecord;
use App\Services\LocalAiDetector;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class ClassifyImageAnalysis implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 5;

    public array $backoff = [5, 15, 30, 60];

    public int $timeout = 80;

    public bool $failOnTimeout = true;

    public function __construct(public readonly int $analysisId)
    {
    }

    public function handle(LocalAiDetector $classifier): void
    {
        $analysis = ImageAnalysis::query()->find($this->analysisId);
        $claimableStatuses = $this->attempts() > 1
            ? ['pending', 'processing']
            : ['pending'];

        if (
            ! $analysis instanceof ImageAnalysis
            || ! \in_array($analysis->status, $claimableStatuses, true)
        ) {
            return;
        }

        $claimed = ImageAnalysis::query()->whereKey($this->analysisId)
            ->whereIn('status', $claimableStatuses)
            ->update(['status' => 'processing']);

        if ($claimed === 0) {
            return;
        }

        try {
            $prediction = $classifier->classify($analysis);

            DB::transaction(function () use ($analysis, $prediction): void {
                $lockedAnalysis = ImageAnalysis::query()
                    ->whereKey($analysis->getKey())
                    ->lockForUpdate()
                    ->firstOrFail();

                if ($lockedAnalysis->status !== 'processing') {
                    return;
                }

                $lockedAnalysis->result_label = $prediction['label'];
                $lockedAnalysis->confidence_score = $prediction['score'];
                $lockedAnalysis->model_name = $prediction['model'];
                $lockedAnalysis->prediction_details = $prediction['details'];
                $lockedAnalysis->status = 'completed';
                $lockedAnalysis->save();
            });
        } catch (ImageClassificationException $exception) {
            if ($this->isRetryable($exception)) {
                Log::warning('Retrying queued local AI classification.', [
                    'analysis_id' => $analysis->getKey(),
                    'attempt' => $this->attempts(),
                    'max_attempts' => $this->tries,
                    ...$exception->diagnosticContext(),
                ]);

                throw $exception;
            }

            $this->fail($exception);
        } catch (Throwable $exception) {
            $this->fail($exception);
        }
    }

    public function failed(?Throwable $exception): void
    {
        DB::transaction(function (): void {
            $analysis = ImageAnalysis::query()
                ->whereKey($this->analysisId)
                ->lockForUpdate()
                ->first();

            if (! $analysis instanceof ImageAnalysis || $analysis->status === 'completed') {
                return;
            }

            $analysis->result_label = null;
            $analysis->confidence_score = null;
            $analysis->model_name = null;
            $analysis->prediction_details = null;
            $analysis->status = 'failed';
            $analysis->save();

            UsageRecord::query()
                ->where('image_analysis_id', $analysis->getKey())
                ->where('usage_type', 'analysis')
                ->delete();
        }, 3);

        $failureContext = $exception instanceof ImageClassificationException
            ? $exception->diagnosticContext()
            : ($exception instanceof Throwable
                ? ImageClassificationException::contextFor($exception, 'queue', 'queue_job_failed', 500, null)
                : ['exception_class' => null, 'stage' => 'queue', 'failure_type' => 'unknown']);
        Log::error('Queued image analysis job failed.', [
            'analysis_id' => $this->analysisId,
            'attempts' => $this->attempts(),
            'failure_reason' => $exception instanceof ImageClassificationException
                ? $exception->getMessage()
                : 'Unexpected internal error during image classification.',
            ...$failureContext,
        ]);
    }

    private function isRetryable(ImageClassificationException $exception): bool
    {
        if ($this->job?->getConnectionName() === 'sync') {
            return false;
        }

        if (\in_array($exception->failureType, ['local_detector_unavailable', 'local_detector_not_ready'], true)) {
            return true;
        }

        if (! \in_array($exception->failureType, ['local_detector_request_failed', 'unexpected_detector_ensemble'], true)) {
            return false;
        }

        $status = $exception->upstreamStatus;

        return $status === null || \in_array($status, [408, 425, 429], true) || $status >= 500;
    }
}
