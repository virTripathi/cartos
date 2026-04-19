<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('demo_product_events', function (Blueprint $table): void {
            $table->id();
            $table->string('request_fingerprint', 64)->index();
            $table->string('idempotency_key')->unique();
            $table->string('event_type', 64)->default('product.created');
            $table->string('product_id')->nullable()->index();
            $table->string('product_title');
            $table->string('product_handle')->nullable();
            $table->string('sku')->nullable();
            $table->unsignedInteger('price_minor')->nullable();
            $table->string('channel_intent', 80)->nullable();
            $table->string('status', 40)->default('pending');
            $table->boolean('duplicate')->default(false);
            $table->json('trigger_response')->nullable();
            $table->text('error_message')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('demo_product_events');
    }
};
