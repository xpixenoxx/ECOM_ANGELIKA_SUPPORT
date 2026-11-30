'use server';

import { createClient } from '@/lib/supabase/server';
import { CONTENT_ADMIN_ROLES, getAdminClient, logAdminAction } from '@/lib/supabase/admin-auth';
import { isReservedSystemBlockKey } from '@/lib/utils/content-block-guard';
import { safeRevalidatePath } from '@/lib/utils/revalidate';
import {
  ContentBlockInput,
  ContentBlockListResult,
  ContentBlockSingleResult,
  ContentBlockMutationResult,
  ContentBlockType,
  CONTENT_BLOCK_DEFAULT_CONTENT,
  CONTENT_BLOCK_DEFAULT_SETTINGS,
} from './content-blocks-types';

/**
 * Get all content blocks for admin (including drafts), excluding reserved internal records
 */
export async function getContentBlocksAdmin(): Promise<ContentBlockListResult> {
  try {
    const { supabase, isAdmin } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }

    const { data: blocks, error } = await supabase
      .from('content_blocks')
      .select('*')
      .not('key', 'like', 'otp_%')
      .not('key', 'like', 'inquiry_%')
      .not('key', 'like', 'circle_sub_%')
      .not('key', 'like', 'newsletter_sub_%')
      .not('key', 'like', 'circle_update_%')
      .not('key', 'like', 'product_return_policy_%')
      .neq('key', 'whatsapp_flows_config')
      .order('sort_order', { ascending: true, nullsFirst: true })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Get content blocks error:', error);
      return { success: false, error: error.message };
    }

    const visibleBlocks = (blocks || []).filter((b: any) => !isReservedSystemBlockKey(b.key));
    return { success: true, blocks: visibleBlocks };
  } catch (error: any) {
    console.error('Get content blocks error:', error);
    return { success: false, error: error?.message || 'Failed to fetch content blocks' };
  }
}

/**
 * Get published content blocks for frontend rendering (never exposes reserved internal blocks)
 */
export async function getPublishedContentBlocks(): Promise<ContentBlockListResult> {
  try {
    const supabase = createClient();

    const { data: blocks, error } = await supabase
      .from('content_blocks')
      .select('*')
      .eq('is_active', true)
      .not('published_at', 'is', null)
      .lte('published_at', new Date().toISOString())
      .not('key', 'like', 'otp_%')
      .not('key', 'like', 'inquiry_%')
      .not('key', 'like', 'circle_sub_%')
      .not('key', 'like', 'newsletter_sub_%')
      .not('key', 'like', 'circle_update_%')
      .not('key', 'like', 'product_return_policy_%')
      .neq('key', 'whatsapp_flows_config')
      .order('sort_order', { ascending: true, nullsFirst: true })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Get published content blocks error:', error);
      return { success: false, error: error.message };
    }

    const safeBlocks = (blocks || []).filter((b: any) => !isReservedSystemBlockKey(b.key));
    return { success: true, blocks: safeBlocks };
  } catch (error: any) {
    console.error('Get published content blocks error:', error);
    return { success: false, error: error?.message || 'Failed to fetch content blocks' };
  }
}

/**
 * Get a single content block by ID (blocks reserved system keys)
 */
export async function getContentBlock(id: string): Promise<ContentBlockSingleResult> {
  try {
    const { supabase, isAdmin } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }

    const { data: block, error } = await supabase
      .from('content_blocks')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      return { success: false, error: error.message };
    }
    if (isReservedSystemBlockKey(block?.key)) {
      return { success: false, error: 'Forbidden: reserved internal system block' };
    }

    return { success: true, block };
  } catch (error: any) {
    console.error('Get content block error:', error);
    return { success: false, error: error?.message || 'Failed to fetch content block' };
  }
}

/**
 * Create a new content block
 */
export async function createContentBlock(input: ContentBlockInput): Promise<ContentBlockMutationResult> {
  try {
    const { supabase, isAdmin, userId } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }
    if (isReservedSystemBlockKey(input.key)) {
      return { success: false, error: 'Forbidden: cannot use a reserved system key prefix' };
    }

    const { data: existing } = await supabase
      .from('content_blocks')
      .select('id')
      .eq('key', input.key)
      .maybeSingle();

    if (existing) {
      return { success: false, error: 'A content block with this key already exists' };
    }

    const { data: block, error } = await supabase
      .from('content_blocks')
      .insert({
        ...input,
        content: input.content || CONTENT_BLOCK_DEFAULT_CONTENT[input.type as ContentBlockType] || {},
        settings: input.settings || CONTENT_BLOCK_DEFAULT_SETTINGS[input.type as ContentBlockType] || {},
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();

    if (error) {
      console.error('Create content block error:', error);
      return { success: false, error: error.message };
    }

    await logAdminAction({
      actorId: userId,
      action: 'create_content_block',
      entityType: 'content_block',
      entityId: block.id,
      afterState: { key: block.key, type: block.type },
    });

    safeRevalidatePath('/admin/content/blocks');
    safeRevalidatePath('/');

    return { success: true, block };
  } catch (error: any) {
    console.error('Create content block error:', error);
    return { success: false, error: error?.message || 'Failed to create content block' };
  }
}

/**
 * Update a content block
 */
export async function updateContentBlock(id: string, input: Partial<ContentBlockInput>): Promise<ContentBlockMutationResult> {
  try {
    const { supabase, isAdmin, userId } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }

    const { data: currentRow } = await supabase
      .from('content_blocks')
      .select('id, key')
      .eq('id', id)
      .maybeSingle();

    if (!currentRow || isReservedSystemBlockKey(currentRow.key) || (input.key && isReservedSystemBlockKey(input.key))) {
      return { success: false, error: 'Forbidden: reserved internal system block cannot be modified' };
    }

    if (input.key) {
      const { data: existing } = await supabase
        .from('content_blocks')
        .select('id')
        .eq('key', input.key)
        .neq('id', id)
        .maybeSingle();

      if (existing) {
        return { success: false, error: 'A content block with this key already exists' };
      }
    }

    const updatePayload: any = {
      ...input,
      updated_at: new Date().toISOString(),
    };
    if (userId) {
      updatePayload.updated_by = userId;
    }

    const { data: block, error } = await supabase
      .from('content_blocks')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Update content block error:', error);
      return { success: false, error: error.message };
    }

    await logAdminAction({
      actorId: userId,
      action: 'update_content_block',
      entityType: 'content_block',
      entityId: id,
      afterState: { key: block.key, type: block.type },
    });

    safeRevalidatePath('/admin/content/blocks');
    safeRevalidatePath('/');

    return { success: true, block };
  } catch (error: any) {
    console.error('Update content block error:', error);
    return { success: false, error: error?.message || 'Failed to update content block' };
  }
}

/**
 * Delete a content block
 */
export async function deleteContentBlock(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { supabase, isAdmin, userId } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }

    const { data: existingBlock } = await supabase
      .from('content_blocks')
      .select('id, key')
      .eq('id', id)
      .maybeSingle();

    if (!existingBlock || isReservedSystemBlockKey(existingBlock.key)) {
      return { success: false, error: 'Forbidden: reserved internal system block cannot be deleted' };
    }

    const { error } = await supabase
      .from('content_blocks')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Delete content block error:', error);
      return { success: false, error: error.message };
    }

    await logAdminAction({
      actorId: userId,
      action: 'delete_content_block',
      entityType: 'content_block',
      entityId: id,
    });

    safeRevalidatePath('/admin/content/blocks');
    safeRevalidatePath('/');

    return { success: true };
  } catch (error: any) {
    console.error('Delete content block error:', error);
    return { success: false, error: error?.message || 'Failed to delete content block' };
  }
}

/**
 * Reorder content blocks (update sort_order)
 */
export async function reorderContentBlocks(blockIds: string[]): Promise<{ success: boolean; error?: string }> {
  try {
    const { supabase, isAdmin, userId } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }

    const { data: targetBlocks } = await supabase
      .from('content_blocks')
      .select('id, key')
      .in('id', blockIds);

    if ((targetBlocks || []).some((b: any) => isReservedSystemBlockKey(b.key))) {
      return { success: false, error: 'Forbidden: reserved internal system blocks cannot be reordered' };
    }

    const updates = blockIds.map((id, index) => {
      const updateData: any = { sort_order: index };
      if (userId) updateData.updated_by = userId;
      return supabase
        .from('content_blocks')
        .update(updateData)
        .eq('id', id);
    });

    const results = await Promise.all(updates);

    const errors = results.filter(r => r.error);
    if (errors.length > 0) {
      return { success: false, error: 'Some blocks failed to reorder' };
    }

    await logAdminAction({
      actorId: userId,
      action: 'reorder_content_blocks',
      entityType: 'content_block',
      afterState: { blockIds },
    });

    safeRevalidatePath('/admin/content/blocks');
    safeRevalidatePath('/');

    return { success: true };
  } catch (error: any) {
    console.error('Reorder content blocks error:', error);
    return { success: false, error: error?.message || 'Failed to reorder content blocks' };
  }
}

/**
 * Toggle content block active/published status
 */
export async function toggleContentBlockStatus(id: string, isActive: boolean, publish: boolean = false): Promise<ContentBlockMutationResult> {
  try {
    const { supabase, isAdmin, userId } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }

    const { data: existingBlock } = await supabase
      .from('content_blocks')
      .select('id, key')
      .eq('id', id)
      .maybeSingle();

    if (!existingBlock || isReservedSystemBlockKey(existingBlock.key)) {
      return { success: false, error: 'Forbidden: reserved internal system block cannot be published or toggled' };
    }

    const updateData: any = {
      is_active: isActive,
      updated_at: new Date().toISOString(),
    };
    if (userId) {
      updateData.updated_by = userId;
    }

    if (publish && isActive) {
      updateData.published_at = new Date().toISOString();
    } else if (!isActive) {
      updateData.published_at = null;
    }

    const { data: block, error } = await supabase
      .from('content_blocks')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Toggle content block status error:', error);
      return { success: false, error: error.message };
    }

    await logAdminAction({
      actorId: userId,
      action: 'toggle_content_block',
      entityType: 'content_block',
      entityId: id,
      afterState: { key: block.key, isActive, publish },
    });

    safeRevalidatePath('/admin/content/blocks');
    safeRevalidatePath('/');

    return { success: true, block };
  } catch (error: any) {
    console.error('Toggle content block status error:', error);
    return { success: false, error: error?.message || 'Failed to toggle status' };
  }
}

/**
 * Duplicate a content block
 */
export async function duplicateContentBlock(id: string): Promise<ContentBlockMutationResult> {
  try {
    const { supabase, isAdmin, userId } = await getAdminClient(CONTENT_ADMIN_ROLES);

    if (!isAdmin) {
      return { success: false, error: 'Unauthorized' };
    }

    const { data: original, error: fetchError } = await supabase
      .from('content_blocks')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !original) {
      return { success: false, error: 'Content block not found' };
    }
    if (isReservedSystemBlockKey(original.key)) {
      return { success: false, error: 'Forbidden: reserved internal system block cannot be duplicated' };
    }

    const baseKey = original.key;
    let newKey = `${baseKey}-copy`;
    let counter = 1;

    while (true) {
      const { data: existing } = await supabase
        .from('content_blocks')
        .select('id')
        .eq('key', newKey)
        .maybeSingle();

      if (!existing) break;
      counter++;
      newKey = `${baseKey}-copy-${counter}`;
    }

    const { data: block, error } = await supabase
      .from('content_blocks')
      .insert({
        key: newKey,
        type: original.type,
        title: original.title ? `${original.title} (Copy)` : null,
        content: original.content,
        settings: original.settings,
        is_active: false,
        published_at: null,
        created_by: userId,
        updated_by: userId,
      })
      .select()
      .single();

    if (error) {
      console.error('Duplicate content block error:', error);
      return { success: false, error: error.message };
    }

    safeRevalidatePath('/admin/content/blocks');

    return { success: true, block };
  } catch (error: any) {
    console.error('Duplicate content block error:', error);
    return { success: false, error: error?.message || 'Failed to duplicate content block' };
  }
}
