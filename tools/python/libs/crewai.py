# needs: gn_ai
"""CrewAI, practice size: every helper does its task in turn, with practice answers."""
import re
from gn_ai import answer, tell

LLM = lambda *a, **k: None


class Agent:
    def __init__(self, role='', goal='', backstory='', tools=(), llm=None, verbose=False, **k):
        self.role, self.goal, self.backstory, self.tools = role, goal, backstory, tools


class Task:
    def __init__(self, description='', expected_output='', agent=None, context=None, **k):
        self.description, self.expected_output, self.agent, self.output = description, expected_output, agent, None


class Process:
    sequential, hierarchical = 'sequential', 'hierarchical'


class CrewOutput:
    def __init__(self, tasks):
        self.tasks_output, self.raw = [t.output for t in tasks], tasks[-1].output

    __str__ = lambda self: self.raw


class Crew:
    def __init__(self, agents=(), tasks=(), process=None, verbose=False, **k):
        self.agents, self.tasks = agents, tasks

    def kickoff(self, inputs=None):
        tell('AI')
        for t in self.tasks:
            say = re.sub(r'\{(\w+)\}', lambda m: str((inputs or {}).get(m[1], m[0])), t.description)
            t.output = answer(say)
            print('%s: %s' % (t.agent.role if t.agent else 'Helper', t.output))
        return CrewOutput(self.tasks)
