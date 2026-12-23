<script lang="ts">
  import { onMount } from 'svelte';
  import { matchesRealtimeRefresh, onRealtimeRefresh } from '$lib/client/realtimeRefresh';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';
  import { Button } from '$lib/components/ui/button';
  import { Textarea } from '$lib/components/ui/textarea';
  import { CheckSquare, Plus, Trash2, ExternalLink, Loader2 } from 'lucide-svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import type { PageData } from './$types';
  
  interface Todo {
    id: string;
    content: string;
    completed: boolean;
    createdAt: number;
    messageLink?: string;
  }
  
  let { data }: { data: PageData } = $props();
  
  let todos = $state<Todo[]>([]);
  let isLoading = $state(false);
  let error = $state<string | null>(null);
  let newTodoContent = $state('');
  let isAdding = $state(false);
  let showAddDialog = $state(false);
  
  async function loadTodos() {
    isLoading = true;
    error = null;
    
    try {
      const response = await fetch('/api/todos');
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Failed to load todos');
      }
      
      const result = await response.json();
      
      // Handle response format: { success: true, data: { todos: [...] } }
      if (result.success && result.data) {
        todos = result.data.todos || [];
      } else if (result.data) {
        todos = result.data.todos || result.data || [];
      } else {
        todos = [];
      }
    } catch (err: any) {
      console.error('Failed to load todos:', err);
      error = err.message || 'Failed to load todos';
      todos = [];
    } finally {
      isLoading = false;
    }
  }
  
  async function addTodo() {
    if (!newTodoContent.trim()) return;
    
    isAdding = true;
    error = null;
    
    try {
      const response = await fetch('/api/todos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          content: newTodoContent.trim()
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Failed to add todo');
      }
      
      const result = await response.json();
      
      if (result.success && result.data) {
        todos = [...todos, result.data];
        newTodoContent = '';
        showAddDialog = false;
      } else if (result.data) {
        todos = [...todos, result.data];
        newTodoContent = '';
        showAddDialog = false;
      } else {
        error = result.error || 'Failed to add todo';
      }
    } catch (err: any) {
      console.error('Failed to add todo:', err);
      error = err.message || 'Failed to add todo';
    } finally {
      isAdding = false;
    }
  }
  
  async function toggleTodo(todo: Todo) {
    try {
      const response = await fetch(`/api/todos?id=${todo.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          completed: !todo.completed
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Failed to update todo');
      }
      
      const result = await response.json();
      
      if (result.success && result.data) {
        todos = todos.map(t => t.id === todo.id ? result.data : t);
      } else if (result.data) {
        todos = todos.map(t => t.id === todo.id ? result.data : t);
      } else {
        error = result.error || 'Failed to update todo';
      }
    } catch (err: any) {
      console.error('Failed to toggle todo:', err);
      error = err.message || 'Failed to update todo';
    }
  }
  
  async function deleteTodo(todo: Todo) {
    try {
      const response = await fetch(`/api/todos?id=${todo.id}`, {
        method: 'DELETE'
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Failed to delete todo');
      }
      
      const result = await response.json();
      
      if (result.success || result.data) {
        todos = todos.filter(t => t.id !== todo.id);
      } else {
        error = result.error || 'Failed to delete todo';
      }
    } catch (err: any) {
      console.error('Failed to delete todo:', err);
      error = err.message || 'Failed to delete todo';
    }
  }
  
  function formatDate(timestamp: number): string {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }
  
  onMount(() => {
    void loadTodos();

    return onRealtimeRefresh((detail) => {
      if (matchesRealtimeRefresh(detail, 'todo')) {
        void loadTodos();
      }
    });
  });
  
  let activeTodos = $derived(todos.filter(t => !t.completed));
  let completedTodos = $derived(todos.filter(t => t.completed));
</script>

<svelte:head>
  <title>Todos - Dashboard</title>
</svelte:head>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Todos</CardTitle>
      </div>
      <DashboardPageActions>
        <Button onclick={() => showAddDialog = true}>
          <Plus class="h-4 w-4 mr-2" />
          Add Todo
        </Button>
      </DashboardPageActions>
    </CardHeader>
  </Card>

  {#if error}
    <Card class="border-destructive">
      <CardContent class="pt-6">
        <p class="text-destructive">{error}</p>
      </CardContent>
    </Card>
  {/if}
  
  {#if isLoading}
    <Card>
      <CardContent class="pt-6 flex items-center justify-center py-12">
        <Loader2 class="h-6 w-6 animate-spin text-muted-foreground" />
      </CardContent>
    </Card>
  {:else if todos.length === 0}
    <Card>
      <CardContent class="pt-6 text-center py-12">
        <CheckSquare class="h-12 w-12 mx-auto text-muted-foreground mb-4" />
        <p class="text-muted-foreground">No todos yet. Add one to get started!</p>
      </CardContent>
    </Card>
  {:else}
    {#if activeTodos.length > 0}
      <Card>
        <CardHeader>
          <CardTitle>Active Todos ({activeTodos.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="space-y-4">
            {#each activeTodos as todo (todo.id)}
              <div class="flex items-start gap-4 p-4 rounded-lg border border-border/50 hover:border-border transition-colors">
                <div class="mt-0.5 flex-shrink-0">
                  <Checkbox
                    checked={todo.completed}
                    onCheckedChange={() => toggleTodo(todo)}
                  />
                </div>
                <div class="flex-1 min-w-0 space-y-2">
                  <p class="text-sm leading-relaxed whitespace-pre-wrap break-words">{todo.content}</p>
                  <div class="flex items-center gap-3 pt-1">
                    {#if todo.messageLink}
                      <a
                        href={todo.messageLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1.5"
                      >
                        <ExternalLink class="h-3 w-3" />
                        Jump to message
                      </a>
                    {/if}
                    <span class="text-xs text-muted-foreground">
                      Created {formatDate(todo.createdAt)}
                    </span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onclick={() => deleteTodo(todo)}
                  class="flex-shrink-0 text-destructive hover:text-destructive mt-0.5"
                >
                  <Trash2 class="h-4 w-4" />
                </Button>
              </div>
            {/each}
          </div>
        </CardContent>
      </Card>
    {/if}
    
    {#if completedTodos.length > 0}
      <Card>
        <CardHeader>
          <CardTitle>Completed ({completedTodos.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="space-y-4">
            {#each completedTodos as todo (todo.id)}
              <div class="flex items-start gap-4 p-4 rounded-lg border border-border/50 opacity-60 hover:opacity-100 transition-opacity">
                <div class="mt-0.5 flex-shrink-0">
                  <Checkbox
                    checked={todo.completed}
                    onCheckedChange={() => toggleTodo(todo)}
                  />
                </div>
                <div class="flex-1 min-w-0 space-y-2">
                  <p class="text-sm leading-relaxed line-through whitespace-pre-wrap break-words">{todo.content}</p>
                  <div class="flex items-center gap-3 pt-1">
                    {#if todo.messageLink}
                      <a
                        href={todo.messageLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1.5"
                      >
                        <ExternalLink class="h-3 w-3" />
                        Jump to message
                      </a>
                    {/if}
                    <span class="text-xs text-muted-foreground">
                      Created {formatDate(todo.createdAt)}
                    </span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onclick={() => deleteTodo(todo)}
                  class="flex-shrink-0 text-destructive hover:text-destructive mt-0.5"
                >
                  <Trash2 class="h-4 w-4" />
                </Button>
              </div>
            {/each}
          </div>
        </CardContent>
      </Card>
    {/if}
  {/if}
</DashboardPageContent>

<!-- Add Todo Dialog -->
<Dialog.Root bind:open={showAddDialog}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>Add New Todo</Dialog.Title>
      <Dialog.Description>
        Create a new todo item
      </Dialog.Description>
    </Dialog.Header>
    <div class="space-y-4 py-4">
      <div>
        <label for="todo-content" class="text-sm font-medium mb-2 block">
          Content
        </label>
        <Textarea
          id="todo-content"
          bind:value={newTodoContent}
          placeholder="Enter todo content..."
          class="min-h-[100px]"
          onkeydown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              addTodo();
            }
          }}
        />
      </div>
      {#if error}
        <p class="text-sm text-destructive">{error}</p>
      {/if}
    </div>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => { showAddDialog = false; newTodoContent = ''; error = null; }}>
        Cancel
      </Button>
      {#if isAdding}
        <Button onclick={addTodo} disabled={true}>
          <Loader2 class="h-4 w-4 mr-2 animate-spin" />
          Adding...
        </Button>
      {:else}
        <Button onclick={addTodo} disabled={!newTodoContent.trim()}>
          <Plus class="h-4 w-4 mr-2" />
          Add
        </Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
