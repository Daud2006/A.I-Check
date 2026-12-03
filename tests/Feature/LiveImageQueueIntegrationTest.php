<?php

namespace Tests\Feature;

use App\Models\ImageAnalysis;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class LiveImageQueueIntegrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_free_and_premium_uploads_are_classified_by_the_live_ai_engine(): void
    {
        if (getenv('AICHECK_RUN_LIVE_AI_TEST') !== '1') {
            $this->markTestSkipped('Set AICHECK_RUN_LIVE_AI_TEST=1 to run against the local AI Engine.');
        }

        config([
            'queue.default' => 'database',
            'queue.connections.database.retry_after' => 110,
            'services.ai_detector.url' => 'http://127.0.0.1:8000',
            'services.ai_detector.connect_timeout' => 2,
            'services.ai_detector.health_timeout' => 5,
            'services.ai_detector.timeout' => 65,
        ]);
        Storage::fake('image-analyses');

        $freeUser = User::factory()->create();
        $premiumUser = $this->createPremiumUser();

        $freeUpload = $this->actingAs($freeUser)
            ->postJson(route('checker.analyses.store'), [
                'image' => UploadedFile::fake()->image('free-live-test.png', 512, 512),
            ])
            ->assertAccepted()
            ->assertJsonPath('status', 'pending');
        $premiumUpload = $this->actingAs($premiumUser)
            ->postJson(route('checker.analyses.store'), [
                'image' => UploadedFile::fake()->image('premium-live-test.png', 512, 512),
            ])
            ->assertAccepted()
            ->assertJsonPath('status', 'pending');

        $freeAnalysisId = $freeUpload->json('id');
        $premiumAnalysisId = $premiumUpload->json('id');

        $this->assertDatabaseHas('jobs', ['queue' => 'default']);
        $this->assertDatabaseHas('jobs', ['queue' => 'premium']);

        $this->runAnalysisWorkerOnce();
        $this->runAnalysisWorkerOnce();

        foreach ([[$freeUser, $freeAnalysisId], [$premiumUser, $premiumAnalysisId]] as [$user, $analysisId]) {
            $result = $this->actingAs($user)
                ->getJson(route('checker.analyses.show', $analysisId))
                ->assertOk()
                ->assertJsonPath('status', 'completed')
                ->assertJsonPath('model_name', 'simple_ai_image_detector');

            $this->assertContains($result->json('result_label'), ['AI-GENERATED', 'AI-EDITED', 'REAL', 'UNCERTAIN']);
            $this->assertIsFloat($result->json('confidence_score'));
            $this->assertIsArray($result->json('prediction_details.per_model'));
            $this->assertEqualsCanonicalizing(
                ['clip-probe', 'commforensics224', 'commforensics384', 'haywoodsloan'],
                array_keys($result->json('prediction_details.per_model')),
            );
            $this->actingAs($user)
                ->get(route('history'))
                ->assertOk()
                ->assertSee($result->json('result_label'))
                ->assertSee($result->json('original_filename'));
            $this->assertDatabaseHas('usage_records', [
                'image_analysis_id' => $analysisId,
                'quantity' => 1,
            ]);
        }

        $this->assertDatabaseCount('jobs', 0);
        $this->assertDatabaseCount('failed_jobs', 0);
        $this->assertDatabaseCount('usage_records', 2);

        $paths = ImageAnalysis::query()
            ->whereIn('id', [$freeAnalysisId, $premiumAnalysisId])
            ->pluck('image_path');
        foreach ($paths as $path) {
            Storage::disk('image-analyses')->delete($path);
        }
    }

    private function createPremiumUser(): User
    {
        $user = User::factory()->create();
        $plan = Plan::query()->create([
            'name' => 'Live Queue Test Premium',
            'slug' => 'live-queue-test-premium',
            'price' => 29000,
            'currency' => 'IDR',
            'billing_interval' => 'monthly',
            'analysis_limit' => 60,
            'is_active' => true,
        ]);
        $subscription = new Subscription([
            'plan_id' => $plan->id,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addMonth(),
        ]);
        $subscription->status = 'active';
        $user->subscriptions()->save($subscription);

        $payment = new Payment([
            'provider' => 'midtrans',
            'provider_transaction_id' => 'live-queue-test-'.$user->id,
            'amount' => 29000,
            'currency' => 'IDR',
            'paid_at' => now(),
        ]);
        $payment->status = 'paid';
        $payment->subscription()->associate($subscription);
        $user->payments()->save($payment);

        return $user;
    }

    private function runAnalysisWorkerOnce(): void
    {
        $this->artisan('queue:work', [
            'connection' => 'database',
            '--once' => true,
            '--queue' => 'premium,default',
            '--sleep' => 0,
            '--tries' => 5,
            '--timeout' => 85,
        ])->assertExitCode(0);
    }
}
